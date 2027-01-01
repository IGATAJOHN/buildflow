import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { PageTransition } from '../components/PageTransition';
import { AccountPage } from '../features/account/AccountPage';
import { CreateAccountPage } from '../features/account/CreateAccountPage';
import { LoginPage } from '../features/account/LoginPage';
import { CreditsPage } from '../features/billing/CreditsPage';
import { BuilderPage } from '../features/builder/BuilderPage';
import { SiteEditorPage } from '../features/editor/SiteEditorPage';
import { GithubReturnPage } from '../features/github/GithubReturnPage';
import { PublicSitePage } from '../features/publishing/PublicSitePage';
import { PublishPage } from '../features/publishing/PublishPage';
import { SitesDashboardPage } from '../features/sites/SitesDashboardPage';
import { NotFoundPage } from './NotFoundPage';
import { RequireAuth } from './RequireAuth';

/** Wraps each workspace page in the route-change transition, re-keyed per path. */
function Animated({ children }: { children: ReactNode }) {
  const location = useLocation();
  return <PageTransition key={location.pathname}>{children}</PageTransition>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/create-account" element={<CreateAccountPage />} />
      <Route path="/s/:slug/:pagePath?" element={<PublicSitePage />} />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/sites" replace />} />
        <Route path="/sites" element={<Animated><SitesDashboardPage /></Animated>} />
        <Route path="/sites/:siteId/build" element={<Animated><BuilderPage /></Animated>} />
        {/* The earlier section editor. No longer linked; the AI builder replaces it. */}
        <Route path="/sites/:siteId/editor" element={<Animated><SiteEditorPage /></Animated>} />
        <Route path="/sites/:siteId/publish" element={<Animated><PublishPage /></Animated>} />
        <Route path="/credits" element={<Animated><CreditsPage /></Animated>} />
        <Route path="/github" element={<Animated><GithubReturnPage /></Animated>} />
        <Route path="/account" element={<Animated><AccountPage /></Animated>} />
        <Route path="*" element={<Animated><NotFoundPage /></Animated>} />
      </Route>
    </Routes>
  );
}
