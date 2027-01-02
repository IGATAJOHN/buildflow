// Frontend domain types. These mirror the Supabase tables (sites, pages, sections)
// and the Edge Function contracts in supabase/functions/_shared/types.ts.

export type SiteStatus = 'draft' | 'published';

export type ThemePreset = 'evergreen' | 'harbor' | 'sunrise' | 'slate';
export type ThemeAccent = 'citrus' | 'coral' | 'sage' | 'sky';

export interface SiteTheme {
  preset: ThemePreset;
  accent: ThemeAccent;
}

export interface SiteSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  status: SiteStatus;
  theme: SiteTheme;
  updatedAt: string;
  publishedAt: string | null;
  /** Null until the AI builder has produced a version. */
  currentVersionId: string | null;
}

/** Generated site files by name, e.g. `index.html`. */
export type SiteFiles = Record<string, string>;

export interface SiteVersion {
  id: string;
  number: number;
  summary: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** The version this reply produced, if it changed the site. */
  versionId: string | null;
  createdAt: string;
}

/** Everything the chat builder shows for one site. */
export interface BuilderState {
  /** The signed-in user's remaining credits. */
  credits: number;
  /** When free credits next come back. */
  creditsResetAt: string;
  site: SiteSummary;
  /** Oldest first. */
  messages: ChatMessage[];
  /** Newest first. */
  versions: SiteVersion[];
  /** The current version's files, or null before the first one. */
  files: SiteFiles | null;
}

export type SectionKind = 'hero' | 'services' | 'contact' | 'text';

export interface ServicesData {
  items: string[];
}

export interface ContactData {
  address: string;
  phone: string;
  email?: string;
}

export interface Section {
  id: string;
  pageId: string;
  kind: SectionKind;
  heading: string;
  body: string;
  position: number;
  visible: boolean;
  data: Partial<ServicesData & ContactData>;
}

export interface Page {
  id: string;
  siteId: string;
  title: string;
  path: string;
  position: number;
  isHome: boolean;
  sections: Section[];
}

export interface SiteContent {
  site: SiteSummary;
  pages: Page[];
  /** The current AI-built version, which replaces the pages; null for section-based sites. */
  files: SiteFiles | null;
}

export interface CreateSiteInput {
  name: string;
  slug: string;
}

export interface UpdateSiteInput {
  name?: string;
  description?: string;
  theme?: SiteTheme;
}

export interface UpdateSectionInput {
  heading?: string;
  body?: string;
  visible?: boolean;
  data?: Section['data'];
}

export interface CreatePageInput {
  title: string;
}

export interface PublishResult {
  siteId: string;
  slug: string;
  status: SiteStatus;
  publishedAt: string | null;
}

export interface PublishCheck {
  // Same ids as supabase/functions/_shared/publishing.ts runPublishChecks.
  id: 'site-name' | 'home-page' | 'home-content' | 'slug-format';
  label: string;
  value: string;
  requirement: string;
  passed: boolean;
}

export interface PublicSection {
  kind: SectionKind;
  heading: string;
  body: string;
  data: Section['data'];
}

export interface PublicPage {
  title: string;
  path: string;
  isHome: boolean;
  sections: PublicSection[];
}

export interface PublicSite {
  name: string;
  theme: SiteTheme;
  pages: PublicPage[];
  /** Present for AI-built sites, which have no `pages`. */
  files?: SiteFiles;
  publishedAt: string;
}

export type ActivityKind = 'created' | 'edited' | 'published' | 'unpublished';

export interface ActivityEvent {
  id: string;
  siteId: string;
  siteName: string;
  kind: ActivityKind;
  at: string;
}

export interface CreditPack {
  id: string;
  name: string;
  credits: number;
  priceKobo: number;
}

export interface Purchase {
  id: string;
  packName: string;
  credits: number;
  priceKobo: number;
  paidAt: string;
  refunded: boolean;
  /** Paid with Paystack's test mode, so no real money moved. */
  isTest: boolean;
}

export interface Billing {
  balance: number;
  /** The free allowance: `perDay` credits, on up to `daysPerMonth` days of each month. */
  free: { left: number; perDay: number; daysPerMonth: number; resetsAt: string };
  /** Credits left from packs. These don't expire. */
  bought: number;
  packs: CreditPack[];
  /** Completed payments, newest first. */
  purchases: Purchase[];
}

export interface GithubRepository {
  id: number;
  /** owner/name */
  name: string;
  private: boolean;
}

export interface GithubLink {
  repoName: string;
  /** idle: both sides match. waiting: syncs when PageZuri finishes its current work. */
  status: 'idle' | 'waiting' | 'conflict' | 'error';
  message: string;
  syncing: boolean;
  lastVersionId: string | null;
  syncedAt: string | null;
}

export interface NewGithubRepository {
  /** Without the owner. */
  name: string;
  private: boolean;
}

export interface GithubSignIn {
  /** The site it was started from. */
  siteId: string | null;
  /** Where to go on GitHub to install the app, which comes before creating a repository. */
  url: string | null;
  /** Why a new repository couldn't be set up. */
  problem: string | null;
}

export interface GithubState {
  /** Null until the signed-in user connects GitHub. */
  connection: { login: string; repositories: GithubRepository[] } | null;
  /** The repository this site syncs with. */
  link: GithubLink | null;
}

export interface OwnerProfile {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  emailUpdates: boolean;
}

export interface UpdateProfileInput {
  name?: string;
  email?: string;
  emailUpdates?: boolean;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface CreateAccountInput extends Credentials {
  name: string;
}

export interface AuthSession {
  user: OwnerProfile;
  requiresEmailVerification?: boolean;
}
