import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { PageLoading } from '../components/PageLoading';
import { PageTransition } from '../components/PageTransition';
import { CreateAccountPage } from '../features/account/CreateAccountPage';
import { LoginPage } from '../features/account/LoginPage';
import { LandingPage } from '../features/landing/LandingPage';
import { RequireAuth } from './RequireAuth';

// Downloaded when first opened, so the landing and sign-in pages don't wait for the builder and the rest.
const AppShell = lazy(() => import('../components/AppShell').then((m) => ({ default: m.AppShell })));
const AccountPage = lazy(() => import('../features/account/AccountPage').then((m) => ({ default: m.AccountPage })));
const CreditsPage = lazy(() => import('../features/billing/CreditsPage').then((m) => ({ default: m.CreditsPage })));
const BuilderPage = lazy(() => import('../features/builder/BuilderPage').then((m) => ({ default: m.BuilderPage })));
const SiteEditorPage = lazy(() => import('../features/editor/SiteEditorPage').then((m) => ({ default: m.SiteEditorPage })));
const GithubReturnPage = lazy(() => import('../features/github/GithubReturnPage').then((m) => ({ default: m.GithubReturnPage })));
const PublicSitePage = lazy(() => import('../features/publishing/PublicSitePage').then((m) => ({ default: m.PublicSitePage })));
const PublishPage = lazy(() => import('../features/publishing/PublishPage').then((m) => ({ default: m.PublishPage })));
const SitesDashboardPage = lazy(() => import('../features/sites/SitesDashboardPage').then((m) => ({ default: m.SitesDashboardPage })));
const TermsPage = lazy(() => import('../features/legal/TermsPage').then((m) => ({ default: m.TermsPage })));
const PrivacyPage = lazy(() => import('../features/legal/PrivacyPage').then((m) => ({ default: m.PrivacyPage })));
const NotFoundPage = lazy(() => import('./NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

/** Wraps each workspace page in the route-change transition, re-keyed per path. */
function Animated({ children }: { children: ReactNode }) {
  const location = useLocation();
  return <PageTransition key={location.pathname}>{children}</PageTransition>;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoading fullScreen />}>
      <Routes>
        <Route index element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/create-account" element={<CreateAccountPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/s/:slug/:pagePath?" element={<PublicSitePage />} />
        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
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
    </Suspense>
  );
}
