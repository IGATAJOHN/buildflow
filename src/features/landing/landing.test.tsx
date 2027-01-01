import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readIdea, saveIdea } from '../../lib/idea';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());

const NEW_SITE = '/sites/2b7c0d4f-6e32-4a9b-88f1-3d5e7f901b22/build';

describe('Landing page', () => {
  beforeEach(() => testApi.reset());

  it('welcomes signed-out visitors and keeps what they typed while they sign up', async () => {
    await testApi.client.signOut();
    const user = userEvent.setup();
    renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: /Describe your business/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Barber' }));
    expect(screen.getByText(/barbershop in Ibadan/)).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'What would you like to build?' }), 'A flower shop');
    await user.click(screen.getByRole('button', { name: 'Build my website' }));
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(readIdea()).toBe('A flower shop');
  });

  it('takes signed-in people to their sites', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { name: /, Morgan$/ })).toBeInTheDocument();
  });

  it('puts the idea in the message box of a new site, and forgets it once sent', async () => {
    saveIdea('A flower shop');
    const user = userEvent.setup();
    renderApp(NEW_SITE);
    const input = await screen.findByRole('textbox', { name: 'Message' });
    await waitFor(() => expect(input).toHaveValue('A flower shop'));
    await user.type(input, '{Enter}');
    expect(await screen.findByText('Built: A flower shop')).toBeInTheDocument();
    expect(readIdea()).toBe('');
  });
});
