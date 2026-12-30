import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../api/errors';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());

const JUNIPER = '2b7c0d4f-6e32-4a9b-88f1-3d5e7f901b22';
const URL = `/sites/${JUNIPER}/build`;
const noProgress = () => undefined;
const frame = () => screen.getByTitle<HTMLIFrameElement>('Preview of Juniper & Grain Bakery');

describe('Site builder', () => {
  beforeEach(() => testApi.reset());

  it('builds a site from a message and previews it in an isolated frame', async () => {
    const user = userEvent.setup();
    renderApp(URL);
    await user.click(await screen.findByRole('button', { name: /bakery with a menu page/ }));
    const input = screen.getByRole('textbox', { name: 'Message' });
    expect(input).toHaveValue('A warm, modern site for my bakery with a menu page');
    await user.clear(input);
    await user.type(input, 'Fresh bread{Enter}');

    expect(await screen.findByText('Built: Fresh bread')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(frame().srcdoc).toContain('<h1>Fresh bread</h1>');
    expect(frame().getAttribute('sandbox')).not.toContain('allow-same-origin');
  });

  it('follows page links from the preview only', async () => {
    await testApi.client.sendPrompt(JUNIPER, 'One', noProgress);
    renderApp(URL);
    await screen.findByText('Built: One');
    const post = (source: Window | null) =>
      act(() => {
        const data = { type: 'buildflow:navigate', path: 'about.html', hash: '' };
        window.dispatchEvent(new MessageEvent('message', { data, source }));
      });
    // The preview starts listening just after it appears, so send until it responds.
    await waitFor(() => {
      post(frame().contentWindow);
      expect(frame().srcdoc).toContain('<h1>About us</h1>');
    });
    expect(screen.getByRole('combobox', { name: 'Page' })).toHaveDisplayValue('About');

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Page' }), 'Home');
    post(window);
    expect(frame().srcdoc).toContain('<h1>One</h1>');
  });

  it('previews an earlier version and restores it as a new one', async () => {
    const user = userEvent.setup();
    await testApi.client.sendPrompt(JUNIPER, 'One', noProgress);
    await testApi.client.sendPrompt(JUNIPER, 'Two', noProgress);
    renderApp(URL);
    await user.click(await screen.findByRole('button', { name: 'Version history' }));
    await user.click(await screen.findByRole('menuitem', { name: /Version 1: One/ }));
    expect(await screen.findByText(/You’re looking at version 1/)).toBeInTheDocument();
    expect(frame().srcdoc).toContain('<h1>One</h1>');

    await user.click(screen.getByRole('button', { name: 'Restore this version' }));
    expect(await screen.findByText('Restored version 1.')).toBeInTheDocument();
    const state = await testApi.client.getBuilder(JUNIPER);
    expect(state.versions.map((v) => v.number)).toEqual([3, 2, 1]);
    expect(state.files?.['index.html']).toContain('One');
  });

  it('keeps the message when it is not accepted', async () => {
    const user = userEvent.setup();
    renderApp(URL);
    const input = await screen.findByRole('textbox', { name: 'Message' });
    await user.type(input, 'Make it blue');
    vi.spyOn(testApi.client, 'sendPrompt').mockRejectedValueOnce(new ApiError('RATE_LIMITED', 'Daily limit reached.'));
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Daily limit reached.')).toBeInTheDocument();
    expect(input).toHaveValue('Make it blue');
  });

  it('waits for a request that is still running on the server', async () => {
    const state = await testApi.client.getBuilder(JUNIPER);
    const ask = (createdAt: string) => ({
      ...state,
      messages: [{ id: 'm', role: 'user' as const, content: 'Hello', versionId: null, createdAt }],
    });
    const getBuilder = vi.spyOn(testApi.client, 'getBuilder').mockResolvedValue(ask(new Date().toISOString()));
    const { unmount } = renderApp(URL);
    expect(await screen.findByText('Still working on your site…')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), 'x');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await waitFor(() => expect(getBuilder.mock.calls.length).toBeGreaterThan(1));
    unmount();

    getBuilder.mockResolvedValue(ask('2026-01-01T00:00:00Z'));
    renderApp(URL);
    expect(await screen.findByText(/didn’t finish/)).toBeInTheDocument();
  });

  it('publishes the generated site and serves its pages', async () => {
    const user = userEvent.setup();
    await testApi.client.sendPrompt(JUNIPER, 'One', noProgress);
    const { unmount } = renderApp(`/sites/${JUNIPER}/publish`);
    expect(await screen.findByText('2 page(s) built')).toBeInTheDocument();
    expect(frame().srcdoc).toContain('<h1>One</h1>');
    await user.click(screen.getAllByRole('button', { name: 'Publish site' })[0]);
    await screen.findByText('Your site is live');
    unmount();

    renderApp('/s/juniper-grain/about');
    const page = await screen.findByTitle<HTMLIFrameElement>('Juniper & Grain Bakery');
    expect(page.srcdoc).toContain('<h1>About us</h1>');
    expect(page.getAttribute('sandbox')).not.toContain('allow-same-origin');
    expect(within(document.body).queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
  });
});
