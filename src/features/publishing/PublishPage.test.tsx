import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());

const NORTHLINE = '1a6b9c3e-5d21-4f8a-b7e0-2c4d6e8f0a11';
const JUNIPER = '2b7c0d4f-6e32-4a9b-88f1-3d5e7f901b22';

describe('Publish & Preview', () => {
  beforeEach(() => testApi.reset());

  it('shows checks and publishes a draft site', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${JUNIPER}/publish`);
    expect(await screen.findByText('Ready to go live')).toBeInTheDocument();
    expect(screen.getByText('Home page content')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Publish site' })[0]);
    expect(await screen.findByText('Your site is live')).toBeInTheDocument();
    expect(await testApi.client.getPublicSite('juniper-grain')).toMatchObject({ name: 'Juniper & Grain Bakery' });
  });

  it('asks for confirmation before unpublishing', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/publish`);
    await user.click(await screen.findByRole('button', { name: 'Unpublish site' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await expect(testApi.client.getPublicSite('northline-cycle')).resolves.toBeTruthy();

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await user.click(await screen.findByRole('button', { name: 'Unpublish site' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Unpublish site' }));
    expect(await screen.findByText('Your site is offline')).toBeInTheDocument();
    await expect(testApi.client.getPublicSite('northline-cycle')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('disables publishing until failing checks are fixed', async () => {
    const content = await testApi.client.getSiteContent(JUNIPER);
    for (const section of content.pages[0].sections) await testApi.client.updateSection(section.id, { visible: false });
    renderApp(`/sites/${JUNIPER}/publish`);
    expect(await screen.findByText('Before you go live')).toBeInTheDocument();
    expect(screen.getByText('Needs attention')).toBeInTheDocument();
    for (const button of screen.getAllByRole('button', { name: 'Publish site' })) expect(button).toBeDisabled();
  });

  it('shows the publishing activity tab', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/publish`);
    await user.click(await screen.findByRole('tab', { name: 'Activity' }));
    expect(await screen.findByText('Published')).toBeInTheDocument();
  });
});

describe('Public site', () => {
  beforeEach(() => testApi.reset());

  it('renders the published snapshot without the builder shell', async () => {
    renderApp('/s/northline-cycle');
    expect(await screen.findByRole('heading', { name: 'Ride farther, repair local' })).toBeInTheDocument();
    expect(screen.getByText('(503) 555-0148')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
  });

  it('shows not-published for drafts', async () => {
    renderApp('/s/juniper-grain');
    expect(await screen.findByText('This site isn’t published')).toBeInTheDocument();
  });
});
