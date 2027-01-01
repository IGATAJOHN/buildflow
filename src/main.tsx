import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './app/global.css';

// After a new release, a tab that was already open can ask for page code that no longer exists.
// Reloading picks up the new release. The time check prevents a reload loop.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(window.sessionStorage.getItem('pagezuri:reloadedAt'));
  if (Date.now() - last < 30_000) return;
  event.preventDefault();
  window.sessionStorage.setItem('pagezuri:reloadedAt', String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
