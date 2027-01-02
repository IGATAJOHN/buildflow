import { FunctionsHttpError } from '@supabase/supabase-js';
import type { ApiClient } from './types';
import { ApiError, type ApiErrorCode } from './errors';
import { getSupabaseClient } from '../lib/supabase/client';
import type { Database } from '../lib/supabase/database';
import { readServerEvents } from '../lib/sse';
import { isValidSlug } from '../lib/slug';
import type {
  ActivityEvent,
  AuthSession,
  OwnerProfile,
  Page,
  PublicSite,
  Section,
  SiteContent,
  SiteFiles,
  SiteSummary,
} from '../types/domain';

type SiteRow = Database['public']['Tables']['sites']['Row'];
type PageRow = Database['public']['Tables']['pages']['Row'];
type SectionRow = Database['public']['Tables']['sections']['Row'];
/** Leaves out published_snapshot, which holds a whole copy of the site. */
const SITE_COLUMNS =
  'id, name, slug, description, status, theme, current_version_id, published_at, created_at, updated_at';
const SERVER_ERROR_CODES = [
  'UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'VALIDATION_FAILED', 'CONFLICT', 'RATE_LIMITED', 'NO_CREDITS', 'UNAVAILABLE',
  'NETWORK_ERROR', 'INTERNAL_ERROR',
];
type BackendError = { message?: string; code?: string; status?: number; details?: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mapError(error: BackendError): ApiError {
  const message = error.message || 'The request could not be completed.';
  const code: ApiErrorCode =
    error.code === '23505' || error.status === 409 || (error.status === 422 && /already|registered/i.test(message))
      ? 'CONFLICT'
      : error.status === 401
        ? 'UNAUTHORIZED'
        : error.status === 403 || error.code === '42501'
          ? 'FORBIDDEN'
          : error.status === 404 || error.code === 'PGRST116'
            ? 'NOT_FOUND'
            : error.status && error.status >= 400 && error.status < 500
              ? 'VALIDATION_FAILED'
              : 'INTERNAL_ERROR';
  const details = isRecord(error.details) ? error.details : undefined;
  return new ApiError(code, message, details);
}

function mapSite(row: Omit<SiteRow, 'owner_id' | 'published_snapshot'>): SiteSummary {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    status: row.status,
    theme: row.theme,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    currentVersionId: row.current_version_id,
  };
}

function mapSection(row: SectionRow): Section {
  return {
    id: row.id,
    pageId: row.page_id,
    kind: row.kind,
    heading: row.heading,
    body: row.body,
    position: row.position,
    visible: row.visible,
    data: row.data,
  };
}

function mapPage(row: PageRow, sections: Section[]): Page {
  return {
    id: row.id,
    siteId: row.site_id,
    title: row.title,
    path: row.path,
    position: row.position,
    isHome: row.is_home,
    sections,
  };
}

function profileFromUser(user: {
  id: string;
  email?: string;
  email_confirmed_at?: string;
  user_metadata: Record<string, unknown>;
}): OwnerProfile {
  const pendingEmail = user.user_metadata.pending_email;
  return {
    id: user.id,
    name: typeof user.user_metadata.name === 'string' ? user.user_metadata.name : user.email?.split('@')[0] ?? '',
    email: typeof pendingEmail === 'string' && pendingEmail !== user.email ? pendingEmail : user.email ?? '',
    emailVerified: Boolean(user.email_confirmed_at) && !(typeof pendingEmail === 'string' && pendingEmail !== user.email),
    emailUpdates: typeof user.user_metadata.email_updates === 'boolean' ? user.user_metadata.email_updates : false,
  };
}

function parseSectionData(value: Record<string, unknown>, kind: Section['kind']): Section['data'] {
  if (kind === 'services') {
    const items = value.items ?? [];
    if (!Array.isArray(items) || !items.every((item) => typeof item === 'string')) {
      throw new ApiError('INTERNAL_ERROR', 'The public site response was invalid.');
    }
    return { items };
  }
  if (kind === 'contact') {
    // Owners can publish a contact section before filling in every field.
    const address = value.address ?? '';
    const phone = value.phone ?? '';
    if (
      typeof address !== 'string' ||
      typeof phone !== 'string' ||
      (value.email !== undefined && typeof value.email !== 'string')
    ) {
      throw new ApiError('INTERNAL_ERROR', 'The public site response was invalid.');
    }
    return { address, phone, ...(typeof value.email === 'string' ? { email: value.email } : {}) };
  }
  return {};
}

function parsePublicSite(value: unknown): PublicSite {
  if (!isRecord(value) || typeof value.name !== 'string' || typeof value.publishedAt !== 'string') {
    throw new ApiError('INTERNAL_ERROR', 'The public site response was invalid.');
  }
  const theme = value.theme;
  const pages = value.pages;
  if (
    !isRecord(theme) ||
    !['evergreen', 'harbor', 'sunrise', 'slate'].includes(String(theme.preset)) ||
    !['citrus', 'coral', 'sage', 'sky'].includes(String(theme.accent)) ||
    !Array.isArray(pages)
  ) {
    throw new ApiError('INTERNAL_ERROR', 'The public site response was invalid.');
  }

  const files = value.files;
  if (files !== undefined && !(isRecord(files) && Object.values(files).every((file) => typeof file === 'string'))) {
    throw new ApiError('INTERNAL_ERROR', 'The public site response was invalid.');
  }

  const mappedPages = pages.map((page): PublicSite['pages'][number] => {
    if (!isRecord(page) || typeof page.title !== 'string' || typeof page.path !== 'string' || typeof page.isHome !== 'boolean' || !Array.isArray(page.sections)) {
      throw new ApiError('INTERNAL_ERROR', 'The public site response was invalid.');
    }
    const sections = page.sections.map((section): PublicSite['pages'][number]['sections'][number] => {
      if (
        !isRecord(section) ||
        !['hero', 'services', 'contact', 'text'].includes(String(section.kind)) ||
        typeof section.heading !== 'string' ||
        typeof section.body !== 'string' ||
        !isRecord(section.data)
      ) {
        throw new ApiError('INTERNAL_ERROR', 'The public site response was invalid.');
      }
      const kind = section.kind as Section['kind'];
      return { kind, heading: section.heading, body: section.body, data: parseSectionData(section.data, kind) };
    });
    return { title: page.title, path: page.path, isHome: page.isHome, sections };
  });

  return {
    name: value.name,
    theme: {
      preset: theme.preset as SiteSummary['theme']['preset'],
      accent: theme.accent as SiteSummary['theme']['accent'],
    },
    pages: mappedPages,
    ...(files ? { files: files as SiteFiles } : {}),
    publishedAt: value.publishedAt,
  };
}

async function fetchVersionFiles(versionId: string): Promise<SiteFiles> {
  const { data, error } = await getSupabaseClient().from('site_versions').select('files').eq('id', versionId).single();
  if (error) throw mapError(error);
  return data.files;
}

async function callGithub(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data, error } = await getSupabaseClient().functions.invoke<unknown>('github', { body });
  if (error) return throwFunctionError(error);
  return isRecord(data) ? data : {};
}

function githubUrl(url: unknown): string {
  if (typeof url !== 'string' || !url.startsWith('https://github.com/')) {
    throw new ApiError('INTERNAL_ERROR', 'GitHub could not be opened.');
  }
  return url;
}

async function throwFunctionError(error: Error): Promise<never> {
  if (error instanceof FunctionsHttpError && error.context instanceof Response) {
    const response = error.context;
    const body: unknown = await response.clone().json().catch(() => undefined);
    if (isRecord(body) && isRecord(body.error)) {
      const payload = body.error;
      const details = isRecord(payload.details) ? payload.details : undefined;
      const validCode =
        typeof payload.code === 'string' &&
        SERVER_ERROR_CODES.includes(payload.code);
      throw new ApiError(
        validCode ? payload.code as ApiErrorCode : mapError({ status: response.status }).code,
        typeof payload.message === 'string' ? payload.message : error.message,
        details,
      );
    }
    throw mapError({ status: response.status, message: error.message });
  }
  throw new ApiError('NETWORK_ERROR', 'The request could not reach the server.');
}

/** Goes through our own address (see vercel.json), which caches sites and needs no CORS preflight. */
async function publicSiteRequest(slug: string): Promise<PublicSite> {
  let response: Response;
  try {
    response = await fetch(`/api/public-site?slug=${encodeURIComponent(slug)}`);
  } catch {
    throw new ApiError('NETWORK_ERROR', 'This site is temporarily unavailable.');
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const payload = isRecord(body) && isRecord(body.error) ? body.error : undefined;
    const errorCode = payload?.code;
    const validCode =
      typeof errorCode === 'string' &&
      SERVER_ERROR_CODES.includes(errorCode);
    const code = validCode ? errorCode as ApiErrorCode : mapError({ status: response.status }).code;
    throw new ApiError(code, typeof payload?.message === 'string' ? payload.message : 'This site is temporarily unavailable.');
  }
  return parsePublicSite(body);
}

export const supabaseClient: ApiClient = {
  async getCurrentUser() {
    const { data, error } = await getSupabaseClient().auth.getUser();
    if (error?.status === 401) return null;
    if (error) throw mapError(error);
    return data.user ? profileFromUser(data.user) : null;
  },

  async signIn({ email, password }): Promise<AuthSession> {
    const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw mapError(error);
    if (!data.user) throw new ApiError('UNAUTHORIZED', 'That email and password combination is not recognized.');
    return { user: profileFromUser(data.user) };
  },

  async createAccount({ name, email, password }): Promise<AuthSession> {
    const { data, error } = await getSupabaseClient().auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { name: name.trim(), email_updates: false } },
    });
    if (error) throw mapError(error);
    if (!data.user) throw new ApiError('INTERNAL_ERROR', 'The account could not be created.');
    if (data.user.identities?.length === 0) {
      throw new ApiError('CONFLICT', 'An account with this email already exists. Sign in instead.');
    }
    return { user: profileFromUser(data.user), requiresEmailVerification: !data.session };
  },

  async signOut() {
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) throw mapError(error);
  },

  async updateProfile(input) {
    const supabase = getSupabaseClient();
    const { data: current, error: currentError } = await supabase.auth.getUser();
    if (currentError) throw mapError(currentError);
    const metadata = { ...current.user.user_metadata };
    if (input.name !== undefined) metadata.name = input.name.trim();
    if (input.emailUpdates !== undefined) metadata.email_updates = input.emailUpdates;
    const update: { data: Record<string, unknown>; email?: string } = { data: metadata };
    if (input.email !== undefined && input.email.trim().toLowerCase() !== current.user.email) {
      const email = input.email.trim().toLowerCase();
      metadata.pending_email = email;
      update.email = email;
    }
    const { data, error } = await supabase.auth.updateUser(update);
    if (error) throw mapError(error);
    if (!data.user) throw new ApiError('UNAUTHORIZED', 'Sign in to update your profile.');
    return profileFromUser(data.user);
  },

  async listSites() {
    const { data, error } = await getSupabaseClient().from('sites').select(SITE_COLUMNS).order('updated_at', { ascending: false });
    if (error) throw mapError(error);
    return data.map(mapSite);
  },

  async createSite({ name, slug }) {
    if (!name.trim()) throw new ApiError('VALIDATION_FAILED', 'Give your site a name.');
    if (!isValidSlug(slug)) throw new ApiError('VALIDATION_FAILED', 'Use lowercase letters, numbers, and single hyphens for the address.');
    const { data, error } = await getSupabaseClient()
      .rpc('create_site_with_home', { p_name: name.trim(), p_slug: slug })
      .single();
    if (error?.code === '23505') throw new ApiError('CONFLICT', `The address "${slug}" is already taken. Try another.`);
    if (error) throw mapError(error);
    return mapSite(data);
  },

  async updateSite(siteId, input) {
    if (input.name !== undefined && !input.name.trim()) throw new ApiError('VALIDATION_FAILED', 'Give your site a name.');
    const patch = {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.theme !== undefined ? { theme: input.theme } : {}),
    };
    const { data, error } = await getSupabaseClient().from('sites').update(patch).eq('id', siteId).select(SITE_COLUMNS).single();
    if (error) throw mapError(error);
    return mapSite(data);
  },

  async getSiteContent(siteId): Promise<SiteContent> {
    const supabase = getSupabaseClient();
    const [siteResult, pagesResult] = await Promise.all([
      supabase.from('sites').select(SITE_COLUMNS).eq('id', siteId).single(),
      supabase.from('pages').select('*').eq('site_id', siteId).order('position', { ascending: true }),
    ]);
    if (siteResult.error) throw mapError(siteResult.error);
    if (pagesResult.error) throw mapError(pagesResult.error);
    const pageRows = pagesResult.data;
    const pageIds = pageRows.map((page) => page.id);
    let sectionRows: SectionRow[] = [];
    if (pageIds.length > 0) {
      const { data, error } = await supabase.from('sections').select('*').in('page_id', pageIds).order('position', { ascending: true });
      if (error) throw mapError(error);
      sectionRows = data;
    }
    const pages = pageRows.map((page) =>
      mapPage(page, sectionRows.filter((section) => section.page_id === page.id).map(mapSection)),
    );
    const versionId = siteResult.data.current_version_id;
    return { site: mapSite(siteResult.data), pages, files: versionId ? await fetchVersionFiles(versionId) : null };
  },

  async listActivity(siteId) {
    const { data, error } = await getSupabaseClient().from('sites').select(SITE_COLUMNS).order('updated_at', { ascending: false });
    if (error) throw mapError(error);
    const events: ActivityEvent[] = [];
    for (const row of data) {
      if (siteId !== undefined && row.id !== siteId) continue;
      events.push({ id: `${row.id}:created`, siteId: row.id, siteName: row.name, kind: 'created', at: row.created_at });
      if (row.published_at) {
        events.push({ id: `${row.id}:published`, siteId: row.id, siteName: row.name, kind: 'published', at: row.published_at });
      }
      if (row.updated_at > row.created_at && (!row.published_at || row.updated_at > row.published_at)) {
        events.push({ id: `${row.id}:edited`, siteId: row.id, siteName: row.name, kind: 'edited', at: row.updated_at });
      }
    }
    return events.sort((left, right) => right.at.localeCompare(left.at)).slice(0, 8);
  },

  async updateSection(sectionId, input) {
    const { data, error } = await getSupabaseClient()
      .rpc('update_section_and_touch', {
        p_section_id: sectionId,
        p_heading: input.heading ?? null,
        p_body: input.body ?? null,
        p_visible: input.visible ?? null,
        p_data: input.data ?? null,
      })
      .single();
    if (error) throw mapError(error);
    return mapSection(data);
  },

  async createSection(pageId, kind) {
    const { data, error } = await getSupabaseClient().rpc('create_section', { p_page_id: pageId, p_kind: kind }).single();
    if (error?.code === '23505') throw new ApiError('CONFLICT', 'This page already has a hero section.');
    if (error) throw mapError(error);
    return mapSection(data);
  },

  async deleteSection(sectionId) {
    const { error } = await getSupabaseClient().rpc('delete_section', { p_section_id: sectionId });
    if (error) throw mapError(error);
  },

  async reorderSections(pageId, sectionIds) {
    const { error } = await getSupabaseClient().rpc('reorder_sections', { p_page_id: pageId, p_section_ids: sectionIds });
    if (error) throw mapError(error);
  },

  async createPage(siteId, { title }) {
    const trimmed = title.trim();
    if (!trimmed) throw new ApiError('VALIDATION_FAILED', 'Give the page a title.');
    const path = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'page';
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .rpc('create_page_with_default_section', { p_site_id: siteId, p_title: trimmed, p_path: path })
      .single();
    if (error?.code === '23505') throw new ApiError('CONFLICT', `A page at "/${path}" already exists.`);
    if (error) throw mapError(error);
    const { data: sections, error: sectionError } = await supabase.from('sections').select('*').eq('page_id', data.id).order('position');
    if (sectionError) throw mapError(sectionError);
    return mapPage(data, sections.map(mapSection));
  },

  async getBuilder(siteId) {
    const supabase = getSupabaseClient();
    const [site, messages, versions, credits] = await Promise.all([
      supabase.from('sites').select(SITE_COLUMNS).eq('id', siteId).single(),
      supabase.from('chat_messages').select('*').eq('site_id', siteId).order('created_at', { ascending: false }).limit(200),
      supabase.from('site_versions').select('id, number, summary, created_at').eq('site_id', siteId).order('number', { ascending: false }).limit(100),
      supabase.rpc('get_credits'),
    ]);
    if (site.error) throw mapError(site.error);
    if (messages.error) throw mapError(messages.error);
    if (versions.error) throw mapError(versions.error);
    if (credits.error) throw mapError(credits.error);
    const versionId = site.data.current_version_id;
    return {
      site: mapSite(site.data),
      messages: messages.data
        .map((row) => ({ id: row.id, role: row.role, content: row.content, versionId: row.version_id, createdAt: row.created_at }))
        .reverse(),
      versions: versions.data.map((row) => ({ id: row.id, number: row.number, summary: row.summary, createdAt: row.created_at })),
      credits: credits.data.balance,
      creditsResetAt: credits.data.resets_at,
      files: versionId ? await fetchVersionFiles(versionId) : null,
    };
  },

  getVersionFiles: fetchVersionFiles,

  async sendPrompt(siteId, message, onProgress) {
    const { data, error } = await getSupabaseClient().auth.getSession();
    if (error) throw mapError(error);
    if (!data.session) throw new ApiError('UNAUTHORIZED', 'Sign in to continue.');
    const url = (import.meta.env.VITE_SUPABASE_URL || window.location.origin).replace(/\/+$/, '');
    const dropped = () => new ApiError('NETWORK_ERROR', 'The connection was lost.');

    let response: Response;
    try {
      response = await fetch(`${url}/functions/v1/generate-site`, {
        method: 'POST',
        headers: {
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          Authorization: `Bearer ${data.session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ siteId, message }),
      });
    } catch {
      // Nothing was accepted, so this isn't the "server carries on" case.
      throw new ApiError('UNAVAILABLE', 'We couldn’t reach PageZuri. Check your connection and try again.');
    }
    if (!response.ok || !response.body) {
      const body: unknown = await response.json().catch(() => undefined);
      const payload = isRecord(body) && isRecord(body.error) ? body.error : undefined;
      throw new ApiError(
        typeof payload?.code === 'string' && SERVER_ERROR_CODES.includes(payload.code)
          ? (payload.code as ApiErrorCode)
          : mapError({ status: response.status }).code,
        typeof payload?.message === 'string' ? payload.message : 'PageZuri is unavailable right now. Please try again.',
      );
    }
    try {
      for await (const { event, data: json } of readServerEvents(response.body)) {
        if (event === 'progress') onProgress((JSON.parse(json) as { label: string }).label);
        else if (event === 'done' || event === 'failed') return;
      }
    } catch {
      throw dropped();
    }
    throw dropped();
  },

  async restoreVersion(versionId) {
    const { error } = await getSupabaseClient().rpc('restore_version', { p_version_id: versionId });
    if (error) throw mapError(error);
  },

  async getBilling() {
    const supabase = getSupabaseClient();
    const [credits, packs, purchases] = await Promise.all([
      supabase.rpc('get_credits'),
      supabase.from('credit_packs').select('*').order('position'),
      supabase.from('purchases').select('*').neq('status', 'pending').order('paid_at', { ascending: false }).limit(50),
    ]);
    if (credits.error) throw mapError(credits.error);
    if (packs.error) throw mapError(packs.error);
    if (purchases.error) throw mapError(purchases.error);
    return {
      balance: credits.data.balance,
      free: {
        left: credits.data.free_left,
        perDay: credits.data.free,
        daysPerMonth: credits.data.free_days,
        resetsAt: credits.data.resets_at,
      },
      bought: credits.data.bought_left,
      packs: packs.data.map((row) => ({ id: row.id, name: row.name, credits: row.credits, priceKobo: row.price_kobo })),
      purchases: purchases.data.map((row) => ({
        id: row.id,
        packName: row.pack_name,
        credits: row.credits,
        priceKobo: row.price_kobo,
        paidAt: row.paid_at ?? row.created_at,
        refunded: row.status === 'refunded',
        isTest: row.is_test,
      })),
    };
  },

  async startCheckout(packId) {
    const { data, error } = await getSupabaseClient().functions.invoke<unknown>('start-checkout', { body: { packId } });
    if (error) return throwFunctionError(error);
    if (!isRecord(data) || typeof data.url !== 'string' || !data.url.startsWith('https://')) {
      throw new ApiError('INTERNAL_ERROR', 'The payment page could not be opened.');
    }
    return data.url;
  },

  async confirmPayment(reference) {
    const { data, error } = await getSupabaseClient().functions.invoke<unknown>('confirm-payment', { body: { reference } });
    if (error) return throwFunctionError(error);
    if (!isRecord(data) || typeof data.paid !== 'boolean' || typeof data.credits !== 'number') {
      throw new ApiError('INTERNAL_ERROR', 'The payment response was invalid.');
    }
    return { paid: data.paid, credits: data.credits };
  },

  async getGithub(siteId) {
    const supabase = getSupabaseClient();
    const [connection, link] = await Promise.all([
      supabase.from('github_connections').select('login, repositories').maybeSingle(),
      supabase.from('github_links')
        .select('repo_name, status, message, last_version_id, synced_at, claimed_at')
        .eq('site_id', siteId).maybeSingle(),
    ]);
    if (connection.error) throw mapError(connection.error);
    if (link.error) throw mapError(link.error);
    const row = link.data;
    return {
      connection: connection.data?.login
        ? { login: connection.data.login, repositories: connection.data.repositories }
        : null,
      link: row && {
        repoName: row.repo_name,
        status: row.status,
        message: row.message,
        // A sync that was cut off never reports back; the server takes over after two minutes.
        syncing: row.claimed_at !== null && Date.now() - Date.parse(row.claimed_at) < 120_000,
        lastVersionId: row.last_version_id,
        syncedAt: row.synced_at,
      },
    };
  },

  async connectGithub(siteId, options) {
    const { url } = await callGithub({ action: 'connect', siteId, ...options });
    return githubUrl(url);
  },

  async finishGithub(code, state) {
    const { siteId, url, problem } = await callGithub({ action: 'finish', code, state });
    return {
      siteId: typeof siteId === 'string' ? siteId : null,
      url: url === undefined ? null : githubUrl(url),
      problem: typeof problem === 'string' ? problem : null,
    };
  },

  async linkGithub(siteId, repoId) {
    await callGithub({ action: 'link', siteId, repoId });
  },

  async syncGithub(siteId, prefer) {
    await callGithub({ action: 'sync', siteId, prefer });
  },

  async unlinkGithub(siteId) {
    await callGithub({ action: 'unlink', siteId });
  },

  async publishSite(siteId, publish) {
    const { data, error } = await getSupabaseClient().functions.invoke<unknown>('publish-site', {
      body: { siteId, publish },
    });
    if (error) return throwFunctionError(error);
    if (!isRecord(data) || typeof data.siteId !== 'string' || typeof data.slug !== 'string') {
      throw new ApiError('INTERNAL_ERROR', 'The publish response was invalid.');
    }
    return {
      siteId: data.siteId,
      slug: data.slug,
      status: data.status === 'published' ? 'published' : 'draft',
      publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : null,
    };
  },

  async getPublicSite(slug) {
    return publicSiteRequest(slug);
  },
};