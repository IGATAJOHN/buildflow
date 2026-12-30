/**
 * Domain types shared by the Edge Functions. Row types mirror the PostgreSQL tables documented
 * in `supabase/SCHEMA.md` (snake_case); API/snapshot types use camelCase.
 */

export type SiteStatus = 'draft' | 'published';
export type ThemePreset = 'evergreen' | 'harbor' | 'sunrise' | 'slate';
export type ThemeAccent = 'citrus' | 'coral' | 'sage' | 'sky';
export type SectionKind = 'hero' | 'services' | 'contact' | 'text';

export interface SiteTheme {
  preset: ThemePreset;
  accent: ThemeAccent;
}

export interface ServicesSectionData {
  items: string[];
}

export interface ContactSectionData {
  address: string;
  phone: string;
  email?: string;
}

/** Generated site files by name, e.g. `index.html`. */
export type SiteFiles = Record<string, string>;

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type SectionData = ServicesSectionData | ContactSectionData | Record<string, never>;

/** Row of `public.sites`. */
export interface Site {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string;
  status: SiteStatus;
  theme: SiteTheme;
  /** Set once the AI builder has produced a version; null for section-based sites. */
  current_version_id: string | null;
  published_snapshot: SiteSnapshot | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Row of `public.pages`. */
export interface Page {
  id: string;
  site_id: string;
  title: string;
  path: string;
  position: number;
  is_home: boolean;
}

/** Row of `public.sections`. */
export interface Section {
  id: string;
  page_id: string;
  kind: SectionKind;
  heading: string;
  body: string;
  position: number;
  visible: boolean;
  data: SectionData;
}

export interface PageWithSections extends Page {
  sections: Section[];
}

/** Immutable public copy of a site, stored in `sites.published_snapshot`. */
export interface SnapshotSection {
  kind: SectionKind;
  heading: string;
  body: string;
  data: SectionData;
}

export interface SnapshotPage {
  title: string;
  path: string;
  isHome: boolean;
  sections: SnapshotSection[];
}

export interface SiteSnapshot {
  name: string;
  theme: SiteTheme;
  pages: SnapshotPage[];
  /** Present for sites made with the AI builder; `pages` is then empty. */
  files?: SiteFiles;
}

export type PublishCheckId = 'site-name' | 'home-page' | 'home-content' | 'slug-format';

export interface PublishCheck {
  id: PublishCheckId;
  label: string;
  passed: boolean;
  message: string;
}

export interface PublishedSiteRecord {
  snapshot: SiteSnapshot;
  publishedAt: string;
}

/** `POST /functions/v1/publish-site` request body. */
export interface PublishSiteRequest {
  siteId: string;
  publish: boolean;
}

/** `POST /functions/v1/publish-site` 200 response. */
export interface PublishSiteResponse {
  siteId: string;
  slug: string;
  status: SiteStatus;
  publishedAt: string | null;
}

/** `GET /functions/v1/public-site?slug=` 200 response. */
export interface PublicSiteResponse {
  name: string;
  theme: SiteTheme;
  pages: SnapshotPage[];
  files?: SiteFiles;
  publishedAt: string;
}

export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy';

export interface ServiceHealth {
  status: 'up' | 'down';
  latencyMs: number;
  error?: string;
}

/** `GET /functions/v1/health` response. */
export interface HealthResponse {
  status: HealthStatus;
  timestamp: string;
  services: {
    database: ServiceHealth;
  };
}
