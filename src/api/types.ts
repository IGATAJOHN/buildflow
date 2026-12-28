import type {
  ActivityEvent,
  AuthSession,
  CreateAccountInput,
  CreatePageInput,
  CreateSiteInput,
  Credentials,
  OwnerProfile,
  Page,
  PublicSite,
  PublishResult,
  Section,
  SiteContent,
  SiteSummary,
  UpdateProfileInput,
  UpdateSectionInput,
  UpdateSiteInput,
} from '../types/domain';

/**
 * The single seam between the UI and the backend. The live Supabase implementation is selected
 * in src/api/index.ts; tests provide a separate fake implementation.
 *
 * Route mapping (plan Section 8):
 *   createAccount  → POST /auth/v1/signup
 *   signIn         → POST /auth/v1/token?grant_type=password
 *   listSites      → GET  /rest/v1/sites
 *   createSite     → POST /rest/v1/sites
 *   updateSite     → PATCH /rest/v1/sites?id=eq.{siteId}
 *   publishSite    → POST /functions/v1/publish-site
 *   getPublicSite  → GET  /functions/v1/public-site?slug={slug}
 * Additional data the UI renders (PostgREST on pages/sections, Supabase Auth user):
 *   getSiteContent, updateSection, createPage, listActivity, getCurrentUser, updateProfile, signOut
 */
export interface ApiClient {
  // Auth
  getCurrentUser(): Promise<OwnerProfile | null>;
  signIn(credentials: Credentials): Promise<AuthSession>;
  createAccount(input: CreateAccountInput): Promise<AuthSession>;
  signOut(): Promise<void>;
  updateProfile(input: UpdateProfileInput): Promise<OwnerProfile>;

  // Sites
  listSites(): Promise<SiteSummary[]>;
  createSite(input: CreateSiteInput): Promise<SiteSummary>;
  updateSite(siteId: string, input: UpdateSiteInput): Promise<SiteSummary>;
  getSiteContent(siteId: string): Promise<SiteContent>;
  listActivity(siteId?: string): Promise<ActivityEvent[]>;

  // Draft content
  updateSection(sectionId: string, input: UpdateSectionInput): Promise<Section>;
  createPage(siteId: string, input: CreatePageInput): Promise<Page>;

  // Publishing
  publishSite(siteId: string, publish: boolean): Promise<PublishResult>;
  getPublicSite(slug: string): Promise<PublicSite>;
}
