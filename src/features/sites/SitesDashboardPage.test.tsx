import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());

describe('Sites Dashboard', () => {
  beforeEach(() => testApi.reset());

  it('lands signed in on the dashboard with the sample sites and KPIs', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { name: /, Morgan$/ })).toBeInTheDocument();
    for (const name of ['Northline Cycle Repair', 'Juniper & Grain Bakery', 'Harborlight Yoga Studio', 'Alder Street Dental']) {
      expect(await screen.findByRole('group', { name })).toBeInTheDocument();
    }
    const northline = screen.getByRole('group', { name: 'Northline Cycle Repair' });
    expect(within(northline).getByText('Published')).toBeInTheDocument();
    expect(within(northline).getByText(/northline-cycle · Edited Dec 16/)).toBeInTheDocument();
    expect(screen.getByText('Your websites', { selector: 'span' })).toBeInTheDocument();
  });

  it('filters sites by search', async () => {
    renderApp('/sites');
    await screen.findByRole('group', { name: 'Alder Street Dental' });
    await userEvent.type(screen.getByRole('textbox', { name: 'Search sites' }), 'yoga');
    expect(screen.getByRole('group', { name: 'Harborlight Yoga Studio' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Alder Street Dental' })).not.toBeInTheDocument();
  });

  it('shows the empty state with a create CTA', async () => {
    testApi.state = 'empty';
    renderApp('/sites');
    expect(await screen.findByText('Create your first website')).toBeInTheDocument();
  });

  it('shows an error with retry that recovers', async () => {
    testApi.state = 'error';
    renderApp('/sites');
    expect(await screen.findByText('We couldn’t load your websites')).toBeInTheDocument();
    testApi.state = 'data';
    await userEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0]);
    expect(await screen.findByRole('group', { name: 'Northline Cycle Repair' })).toBeInTheDocument();
  });

  it('creates a site with a suggested address and opens the editor', async () => {
    const user = userEvent.setup();
    renderApp('/sites');
    await screen.findByRole('group', { name: 'Northline Cycle Repair' });
    await user.click(screen.getAllByRole('button', { name: 'Create a site' })[0]);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: /Business name/ }), 'Fern Hill Florist');
    expect(within(dialog).getByRole('textbox', { name: /Public address/ })).toHaveValue('fern-hill-florist');
    await user.click(within(dialog).getByRole('button', { name: 'Create site' }));
    expect(await screen.findByRole('heading', { name: 'Edit your site' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Hero · Welcome to Fern Hill Florist/ })).toBeInTheDocument();
  });

  it('reports a taken address on the address field', async () => {
    const user = userEvent.setup();
    renderApp('/sites');
    await screen.findByRole('group', { name: 'Northline Cycle Repair' });
    await user.click(screen.getAllByRole('button', { name: 'Create a site' })[0]);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: /Business name/ }), 'Northline Cycle');
    await user.click(within(dialog).getByRole('button', { name: 'Create site' }));
    expect(await within(dialog).findByText(/already taken/)).toBeInTheDocument();
  });
});
