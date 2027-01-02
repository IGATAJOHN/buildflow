import type {
  ActivityEvent,
  AuthSession,
  Billing,
  BuilderState,
  CreateAccountInput,
  CreatePageInput,
  CreateSiteInput,
  GithubSignIn,
  GithubState,
  NewGithubRepository,
  Credentials,
  OwnerProfile,
  Page,
  PublicSite,
  PublishResult,
  Section,
  SectionKind,
  SiteContent,
  SiteFiles,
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
 *   getSiteContent, updateSection, createSection, deleteSection, reorderSections, createPage, listActivity, getCurrentUser, updateProfile, signOut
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
  /** Adds a section with starter content. A page can have one hero, which is always first. */
  createSection(pageId: string, kind: SectionKind): Promise<Section>;
  deleteSection(sectionId: string): Promise<void>;
  /** `sectionIds` lists every section of the page in its new order. */
  reorderSections(pageId: string, sectionIds: string[]): Promise<void>;
  createPage(siteId: string, input: CreatePageInput): Promise<Page>;

  // AI builder
  getBuilder(siteId: string): Promise<BuilderState>;
  getVersionFiles(versionId: string): Promise<SiteFiles>;
  /**
   * Sends a chat message and resolves when the site has been updated or the reply explains why not.
   * Either way the outcome is in the chat. Rejects only when the message wasn't accepted, or with
   * NETWORK_ERROR when the connection dropped (the server carries on).
   */
  sendPrompt(siteId: string, message: string, onProgress: (label: string) => void): Promise<void>;
  /** Makes an earlier version current again, as a new version. */
  restoreVersion(versionId: string): Promise<void>;

  // Credits
  getBilling(): Promise<Billing>;
  /** Starts buying a pack. Returns the address of Paystack's checkout page. */
  startCheckout(packId: string): Promise<string>;
  /** Checks a payment after returning from Paystack, and adds its credits if it went through. */
  confirmPayment(reference: string): Promise<{ paid: boolean; credits: number }>;

  // GitHub
  getGithub(siteId: string): Promise<GithubState>;
  /**
   * Returns the address on GitHub to sign in, or with `install` to choose repositories.
   * With `create`, signing in makes a new repository and links the site to it.
   */
  connectGithub(siteId?: string, options?: { install?: boolean; create?: NewGithubRepository }): Promise<string>;
  /** Completes a sign-in. */
  finishGithub(code: string, state: string): Promise<GithubSignIn>;
  linkGithub(siteId: string, repoId: number): Promise<void>;
  /** `prefer` settles files that were changed in both places. Does nothing for unlinked sites. */
  syncGithub(siteId: string, prefer?: 'github' | 'pagezuri'): Promise<void>;
  unlinkGithub(siteId: string): Promise<void>;

  // Publishing
  publishSite(siteId: string, publish: boolean): Promise<PublishResult>;
  getPublicSite(slug: string): Promise<PublicSite>;
}
