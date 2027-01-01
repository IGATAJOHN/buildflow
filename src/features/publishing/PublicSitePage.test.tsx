import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());

const NORTHLINE = '1a6b9c3e-5d21-4f8a-b7e0-2c4d6e8f0a11';

describe('Public site navigation', () => {
  beforeEach(async () => {
    window.scrollTo = vi.fn();
    testApi.reset();
    await testApi.client.createPage(NORTHLINE, { title: 'Hours' });
    await testApi.client.publishSite(NORTHLINE, true);
  });

  it('moves between pages with real links', async () => {
    const user = userEvent.setup();
    renderApp('/s/northline-cycle');
    const nav = await screen.findByRole('navigation', { name: 'Northline Cycle Repair navigation' });
    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    const hours = within(nav).getByRole('link', { name: 'Hours' });
    expect(hours).toHaveAttribute('href', '/s/northline-cycle/hours');

    await user.click(hours);
    expect(await screen.findByText('Add details for this page.')).toBeInTheDocument();
    expect(screen.queryByText('(503) 555-0148')).not.toBeInTheDocument();
    expect(document.title).toBe('Hours · Northline Cycle Repair');
    // No contact details here, so "Visit us" goes to the page that has them.
    await user.click(screen.getByRole('link', { name: 'Visit us' }));
    expect(await screen.findByText('(503) 555-0148')).toBeInTheDocument();
  });

  it('scrolls "Visit us" to contact details on the same page', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderApp('/s/northline-cycle');
    await userEvent.click(await screen.findByRole('button', { name: 'Visit us' }));
    expect(scroll).toHaveBeenCalledOnce();
  });

  it('opens a page address directly and handles unknown pages', async () => {
    const { unmount } = renderApp('/s/northline-cycle/hours');
    expect(await screen.findByText('Add details for this page.')).toBeInTheDocument();
    unmount();
    renderApp('/s/northline-cycle/nope');
    expect(await screen.findByText('This page doesn’t exist')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /home page/ })).toHaveAttribute('href', '/s/northline-cycle');
  });
});
