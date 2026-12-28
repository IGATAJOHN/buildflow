import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());

const NORTHLINE = '1a6b9c3e-5d21-4f8a-b7e0-2c4d6e8f0a11';

async function openContactSection() {
  const option = await screen.findByRole('option', { name: /Contact · Stop by the workshop/ });
  await userEvent.click(option);
  return option;
}

describe('Site Editor', () => {
  beforeEach(() => testApi.reset());

  it('shows the Northline sections and the live preview', async () => {
    renderApp(`/sites/${NORTHLINE}/editor`);
    expect(await screen.findByRole('option', { name: /Hero · Ride farther, repair local/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Services · Ready for every mile/ })).toBeInTheDocument();
    const preview = screen.getByTestId('site-preview');
    expect(within(preview).getByText('18 Northline Ave, Portland, OR')).toBeInTheDocument();
    expect(screen.getByText(/Theme: Evergreen · Accent: Citrus/)).toBeInTheDocument();
  });

  it('marks edits unsaved, updates the preview, and saves', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/editor`);
    await openContactSection();
    const heading = screen.getByRole('textbox', { name: /Heading/ });
    await user.clear(heading);
    await user.type(heading, 'Visit the workshop');
    expect(screen.getByRole('option', { name: /Contact · Visit the workshop.*Unsaved changes/ })).toBeInTheDocument();
    expect(within(screen.getByTestId('site-preview')).getByText('Visit the workshop')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save changes (1)' }));
    expect(await screen.findByRole('button', { name: 'All changes saved' })).toBeDisabled();
    expect(screen.getByRole('option', { name: /Contact · Visit the workshop.*Saved/ })).toBeInTheDocument();
  });

  it('blocks saving a section without a heading', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/editor`);
    await openContactSection();
    await user.clear(screen.getByRole('textbox', { name: /Heading/ }));
    expect(screen.getByText('Add a heading so visitors know what this section is about.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes (1)' }));
    expect(await screen.findByText(/Add a heading to the contact section before saving/)).toBeInTheDocument();
  });

  it('keeps changes and offers retry when saving fails', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/editor`);
    await openContactSection();
    await user.type(screen.getByRole('textbox', { name: /Phone/ }), ' ext 2');
    testApi.state = 'error';
    await user.click(screen.getByRole('button', { name: 'Save changes (1)' }));
    expect(await screen.findByText('Changes are waiting to sync')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Contact.*Not saved/ })).toBeInTheDocument();

    testApi.state = 'data';
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'All changes saved' })).toBeInTheDocument();
  });

  it('shows the empty pages state and adds a page', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/editor`);
    await screen.findByRole('option', { name: /Hero/ });
    await user.click(screen.getByRole('tab', { name: 'Pages' }));
    expect(screen.getByText('No additional pages yet')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'New page title' }), 'Hours');
    await user.click(screen.getByRole('button', { name: 'Add a page' }));
    expect(await screen.findByRole('cell', { name: '/hours' })).toBeInTheDocument();
    expect(screen.queryByText('No additional pages yet')).not.toBeInTheDocument();
  });

  it('shows a load error for an unknown site', async () => {
    renderApp('/sites/00000000-0000-4000-8000-000000000000/editor');
    expect(await screen.findByText('We couldn’t open this site')).toBeInTheDocument();
  });
});
