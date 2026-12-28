import { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { FluentProvider } from '@fluentui/react-components';
import { AppRoutes } from '../routes/AppRoutes';
import { AuthProvider } from './AuthProvider';
import { ThemeModeProvider, useThemeMode } from './ThemeModeProvider';
import { darkTheme, lightTheme } from './theme';

function ThemedApp() {
  const { resolved } = useThemeMode();

  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
  }, [resolved]);

  return (
    <FluentProvider theme={resolved === 'dark' ? darkTheme : lightTheme} style={{ minHeight: '100vh' }}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </FluentProvider>
  );
}

export function App() {
  return (
    <ThemeModeProvider>
      <ThemedApp />
    </ThemeModeProvider>
  );
}
