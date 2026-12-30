import type { ReactElement } from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { FluentProvider } from '@fluentui/react-components';
import { AuthProvider } from '../app/AuthProvider';
import { ThemeModeProvider } from '../app/ThemeModeProvider';
import { lightTheme } from '../app/theme';
import { AppRoutes } from '../routes/AppRoutes';

/** Renders the full app at a URL (auth, theme, routes) — the closest thing to a real page load. */
export function renderApp(url: string) {
  return render(
    <ThemeModeProvider>
      <FluentProvider theme={lightTheme}>
        <AuthProvider>
          <MemoryRouter initialEntries={[url]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </FluentProvider>
    </ThemeModeProvider>,
  );
}

/** Renders one element under a route pattern without the app shell. */
export function renderAt(element: ReactElement, { path, url }: { path: string; url: string }) {
  return render(
    <ThemeModeProvider>
      <FluentProvider theme={lightTheme}>
        <AuthProvider>
          <MemoryRouter initialEntries={[url]}>
            <Routes>
              <Route path={path} element={element} />
              <Route path="*" element={<div data-testid="navigated" />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </FluentProvider>
    </ThemeModeProvider>,
  );
}

/**
 * A button in the open confirmation dialog. On a busy machine jsdom can miss the dialog taking focus, and
 * Fluent then keeps the dialog aria-hidden, so hidden buttons count too. Real browsers don't do this.
 */
export async function findDialogButton(name: string) {
  const dialog = await screen.findByRole('alertdialog', { hidden: true });
  return within(dialog).getByRole('button', { name, hidden: true });
}
