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

describe('Credits', () => {
  beforeEach(() => {
    testApi.reset();
    vi.mocked(redirectTo).mockClear();
  });

  it('shows the balance and packs, and opens Paystack to buy one', async () => {
    renderApp('/credits');
    expect(await screen.findByText('5 credits left')).toBeInTheDocument();
    expect(screen.getByText(/5 free credits a day, on up to 5 days each month/)).toBeInTheDocument();
    expect(screen.getByText('₦20,000')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Buy Plus' }));
    await waitFor(() => expect(redirectTo).toHaveBeenCalledWith('https://checkout.paystack.com/large'));
  });

  it('explains when checkout can’t start and lets people try again', async () => {
    renderApp('/credits');
    const buy = await screen.findByRole('button', { name: 'Buy Starter' });
    vi.spyOn(testApi.client, 'startCheckout').mockRejectedValueOnce(new ApiError('UNAVAILABLE', 'Payments aren’t set up yet.'));
    await userEvent.click(buy);
    expect(await screen.findByText('Payments aren’t set up yet.')).toBeInTheDocument();
    expect(buy).toBeEnabled();
    expect(redirectTo).not.toHaveBeenCalled();
  });

  it('adds credits after returning from a payment', async () => {
    renderApp('/credits?trxref=paid-medium&reference=paid-medium');
    expect(await screen.findByText('Payment received')).toBeInTheDocument();
    expect(await screen.findByText('37 credits left')).toBeInTheDocument();
    expect(screen.getByText(/5 free and 32 bought/)).toBeInTheDocument();
    expect(screen.getByText('Test payment')).toBeInTheDocument();
  });

  it('says when a payment isn’t confirmed and can check again', async () => {
    renderApp('/credits?reference=cancelled');
    expect(await screen.findByText('We couldn’t confirm your payment yet')).toBeInTheDocument();
    expect(await screen.findByText('5 credits left')).toBeInTheDocument();
    vi.spyOn(testApi.client, 'confirmPayment').mockResolvedValueOnce({ paid: true, credits: 32 });
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Payment received')).toBeInTheDocument();
  });

  it('stops the chat at zero credits and offers an upgrade', async () => {
    for (let i = 0; i < 4; i++) await testApi.client.sendPrompt(JUNIPER, `Change ${i}`, () => undefined);
    const user = userEvent.setup();
    renderApp(`/sites/${JUNIPER}/build`);
    expect(await screen.findByText('1 credit left')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'Last{Enter}');
    expect(await screen.findByText(/You’ve used all your credits/)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'One more');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Upgrade' }));
    expect(await screen.findByText('0 credits left')).toBeInTheDocument();
    expect(screen.getByText(/Your next free credits arrive/)).toBeInTheDocument();
  });
});
