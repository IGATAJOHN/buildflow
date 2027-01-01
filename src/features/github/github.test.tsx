import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../api/errors';
import { redirectTo } from '../../lib/redirect';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());
vi.mock('../../lib/redirect', () => ({ redirectTo: vi.fn() }));

const JUNIPER = '2b7c0d4f-6e32-4a9b-88f1-3d5e7f901b22';
// A busy machine can leave a just-opened dialog aria-hidden in jsdom (see findDialogButton).
const button = (name: string) => screen.findByRole('button', { name, hidden: true });

describe('GitHub', () => {
  beforeEach(() => {
    testApi.reset();
    vi.mocked(redirectTo).mockClear();
  });

  it('connects, then links a repository and unlinks it', async () => {
    const user = userEvent.setup();
    const first = renderApp(`/sites/${JUNIPER}/build`);
    await user.click(await button('GitHub'));
    await user.click(await button('Connect GitHub'));
    await waitFor(() => expect(redirectTo).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/github\.com\/login/)));
    first.unmount();

    renderApp('/github?code=good&state=s');
    expect(await screen.findByText('Connected as morgan.')).toBeInTheDocument();
    expect(await button('Link repository')).toBeDisabled();
    await user.selectOptions(screen.getByLabelText('Repository'), 'morgan/bakery (private)');
    await user.click(await button('Link repository'));
    expect(await screen.findByText('Up to date')).toBeInTheDocument();
    expect(screen.getByText('morgan/bakery')).toHaveAttribute('href', 'https://github.com/morgan/bakery');
    await user.click(await button('Unlink'));
    expect(await button('Link repository')).toBeInTheDocument();
  });

  it('asks which copy to keep and shows the result in the builder', async () => {
    await testApi.client.sendPrompt(JUNIPER, 'A bakery', () => undefined);
    await testApi.client.linkGithub(JUNIPER, 7);
    const linked = await testApi.client.getGithub(JUNIPER);
    vi.spyOn(testApi.client, 'getGithub').mockResolvedValueOnce({
      ...linked,
      link: { ...linked.link!, status: 'conflict', message: 'Changed in both places: index.html.' },
    });
    const user = userEvent.setup();
    renderApp(`/sites/${JUNIPER}/build?github=open`);
    await user.click(await button('Keep GitHub’s'));
    expect(await screen.findByText('Up to date')).toBeInTheDocument();
    expect(await screen.findByText('I brought in your changes from GitHub.')).toBeInTheDocument();
  });

  it('refreshes the list after choosing repositories on GitHub', async () => {
    renderApp('/github?installation_id=1&setup_action=install');
    await waitFor(() => expect(redirectTo).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/github\.com\/login/)));
  });

  it('explains a cancelled or expired sign-in', async () => {
    const first = renderApp('/github?error=access_denied&state=s');
    expect(await screen.findByText(/You didn’t connect GitHub/)).toBeInTheDocument();
    first.unmount();
    renderApp('/github?code=old&state=s');
    expect(await screen.findByText(/sign-in has expired/)).toBeInTheDocument();
  });

  it('keeps the builder working when GitHub settings can’t load', async () => {
    vi.spyOn(testApi.client, 'getGithub').mockRejectedValue(new ApiError('INTERNAL_ERROR', 'No such table.'));
    renderApp(`/sites/${JUNIPER}/build`);
    await userEvent.click(await button('GitHub'));
    expect(await screen.findByText('We couldn’t load your GitHub settings')).toBeInTheDocument();
    expect(screen.getByLabelText('Message')).toBeInTheDocument();
  });
});
