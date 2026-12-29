import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());

const NORTHLINE = '1a6b9c3e-5d21-4f8a-b7e0-2c4d6e8f0a11';
const JUNIPER = '2b7c0d4f-6e32-4a9b-88f1-3d5e7f901b22';

const kinds = async (siteId: string, page = 0) =>
  (await testApi.client.getSiteContent(siteId)).pages[page].sections.map((s) => s.kind);

describe('Editing page sections', () => {
  beforeEach(() => testApi.reset());

  it('adds a contact section, opens it for editing, and offers only one hero', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${JUNIPER}/editor`);
    await user.click(await screen.findByRole('button', { name: 'Add a section' }));
    expect(await screen.findByRole('menuitem', { name: /Hero/ })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('menuitem', { name: /Contact/ }));

    expect(await screen.findByRole('option', { name: /Contact · Get in touch/ })).toHaveAttribute('aria-selected', 'true');
    await user.type(screen.getByRole('textbox', { name: 'Phone' }), '555 0100');
    await user.click(screen.getByRole('button', { name: 'Save changes (1)' }));
    await screen.findByRole('button', { name: 'All changes saved' });
    const { pages } = await testApi.client.getSiteContent(JUNIPER);
    expect(pages[0].sections[1]).toMatchObject({ kind: 'contact', data: { phone: '555 0100' } });
  });

  it('reorders sections but keeps the hero first', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/editor`);
    await screen.findByRole('option', { name: /Hero/ });
    expect(screen.getByRole('button', { name: 'Move section down' })).toBeDisabled();

    await user.click(screen.getByRole('option', { name: /Services/ }));
    expect(screen.getByRole('button', { name: 'Move section up' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Move section down' }));
    await waitFor(() =>
      expect(screen.getAllByRole('option', { name: /·/ }).map((o) => o.textContent?.split(' ')[0])).toEqual(['Hero', 'Contact', 'Services']),
    );
    expect(await kinds(NORTHLINE)).toEqual(['hero', 'contact', 'services']);
  });

  it('deletes a section with unsaved edits only after confirmation', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/editor`);
    await user.click(await screen.findByRole('option', { name: /Services/ }));
    await user.type(screen.getByRole('textbox', { name: /Heading/ }), '!');
    await user.click(screen.getByRole('button', { name: 'Delete section' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(await kinds(NORTHLINE)).toContain('services');

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Delete section' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete section' }));
    await waitFor(() => expect(screen.queryByRole('option', { name: /Services/ })).not.toBeInTheDocument());
    expect(await kinds(NORTHLINE)).toEqual(['hero', 'contact']);
    expect(await screen.findByRole('button', { name: 'All changes saved' })).toBeDisabled();
  });

  it('keeps the sections and explains when a change fails', async () => {
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/editor`);
    await user.click(await screen.findByRole('option', { name: /Services/ }));
    testApi.state = 'error';
    await user.click(screen.getByRole('button', { name: 'Move section down' }));
    expect(await screen.findByText('We couldn’t change this page’s sections')).toBeInTheDocument();
    testApi.state = 'data';
    expect(await kinds(NORTHLINE)).toEqual(['hero', 'services', 'contact']);
  });

  it('edits an extra page and keeps unsaved home edits', async () => {
    await testApi.client.createPage(NORTHLINE, { title: 'Hours' });
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/editor`);
    await user.type(await screen.findByRole('textbox', { name: /Heading/ }), '!');
    await user.click(screen.getByRole('tab', { name: 'Pages' }));
    await user.click(screen.getByRole('button', { name: 'Edit Hours' }));

    const text = await screen.findByRole('textbox', { name: 'Text' });
    expect(text).toHaveValue('Add details for this page.');
    await user.clear(text);
    await user.type(text, 'Open daily');
    expect(within(screen.getByTestId('site-preview')).getByText('Open daily')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes (2)' }));
    await screen.findByRole('button', { name: 'All changes saved' });

    const { pages } = await testApi.client.getSiteContent(NORTHLINE);
    expect(pages[1].sections[0].body).toBe('Open daily');
    expect(pages[0].sections[0].heading).toBe('Ride farther, repair local!');
  });

  it('opens the page holding the section that blocks a save', async () => {
    await testApi.client.createPage(NORTHLINE, { title: 'Hours' });
    const user = userEvent.setup();
    renderApp(`/sites/${NORTHLINE}/editor`);
    await user.clear(await screen.findByRole('textbox', { name: /Heading/ }));
    await user.click(within(screen.getByTestId('site-preview')).getByRole('button', { name: 'Hours' }));
    expect(screen.getByRole('combobox', { name: 'Page' })).toHaveDisplayValue('Hours');
    await user.click(screen.getByRole('button', { name: 'Save changes (1)' }));
    expect(await screen.findByText(/Add a heading to the hero section/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Page' })).toHaveDisplayValue(/Home/);
  });
});
