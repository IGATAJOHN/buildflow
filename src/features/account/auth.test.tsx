import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());

async function signOutFromAccount() {
  const user = userEvent.setup();
  renderApp('/account');
  await user.click(await screen.findByRole('button', { name: 'Sign out' }));
  await screen.findByRole('heading', { name: 'Sign in' });
  return user;
}

describe('Authentication', () => {
  beforeEach(() => testApi.reset());

  it('redirects signed-out visitors to sign in, which offers account creation', async () => {
    await signOutFromAccount();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();
  });

  it('validates and rejects bad credentials, then signs in', async () => {
    const user = await signOutFromAccount();
    await user.click(screen.getByRole('button', { name: 'Sign in to Sprout Sites' }));
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'morgan@northlinecycle.example');
    await user.type(screen.getByLabelText(/Password/), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in to Sprout Sites' }));
    expect(await screen.findByText(/not recognized/)).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/Password/));
    await user.type(screen.getByLabelText(/Password/), 'northline-demo-1');
    await user.click(screen.getByRole('button', { name: 'Sign in to Sprout Sites' }));
    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeInTheDocument();
  });

  it('creates an account, rejecting duplicates first', async () => {
    const user = await signOutFromAccount();
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await screen.findByRole('heading', { name: 'Create your account' });

    await user.click(screen.getByRole('button', { name: 'Create my account' }));
    expect(screen.getByText('Enter your name.')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /Your name/ }), 'Sam Rivera');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'morgan@northlinecycle.example');
    await user.type(screen.getByLabelText(/Password/), 'a-long-password');
    await user.click(screen.getByRole('button', { name: 'Create my account' }));
    expect(await screen.findByText(/already exists/)).toBeInTheDocument();

    const email = screen.getByRole('textbox', { name: /Email/ });
    await user.clear(email);
    await user.type(email, 'sam@example.com');
    await user.click(screen.getByRole('button', { name: 'Create my account' }));
    expect(await screen.findByRole('heading', { name: /, Sam$/ })).toBeInTheDocument();
  });

  it('warns about weak passwords before submit', async () => {
    const user = await signOutFromAccount();
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await user.type(await screen.findByLabelText(/Password/), 'abcdefghi');
    expect(screen.getByText(/Longer passwords/)).toBeInTheDocument();
  });
});

describe('Account page', () => {
  beforeEach(() => testApi.reset());

  it('shows the owner profile and warns when the sign-in email changes', async () => {
    const user = userEvent.setup();
    renderApp('/account');
    const email = await screen.findByRole('textbox', { name: /Sign-in email/ });
    expect(email).toHaveValue('morgan@northlinecycle.example');
    expect(await screen.findByText('4 websites owned by Morgan Lee')).toBeInTheDocument();
    await user.clear(email);
    await user.type(email, 'morgan@new.example');
    expect(screen.getByText(/verify the new address/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText(/Check your inbox/)).toBeInTheDocument();
    expect(screen.getByText('Verification pending')).toBeInTheDocument();
  });
});
