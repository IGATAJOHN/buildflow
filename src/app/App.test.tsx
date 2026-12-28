import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';

vi.mock('../api', async () => (await import('../test/mockApi')).mockApiModule());

describe('App', () => {
  it('boots signed in and persists the dark-mode toggle', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: /, Morgan$/ })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(window.localStorage.getItem('app-theme')).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();
  });
});
