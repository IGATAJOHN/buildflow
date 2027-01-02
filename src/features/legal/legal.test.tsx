import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../../test/render';
import { testApi } from '../../test/mockApi';

vi.mock('../../api', async () => (await import('../../test/mockApi')).mockApiModule());
vi.stubGlobal('scrollTo', () => undefined);

describe('Legal pages', () => {
  beforeEach(() => testApi.reset());

  it('can be read before signing up', async () => {
    await testApi.client.signOut();
    renderApp('/create-account');
    await userEvent.click(await screen.findByRole('link', { name: 'Terms' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Terms of service' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Privacy' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy policy' })).toBeInTheDocument();
  });
});
