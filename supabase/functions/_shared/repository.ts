import type { SupabaseClient } from '@supabase/supabase-js';
import { RepositoryError } from './errors.ts';
import type { PageWithSections, PublishedSiteRecord, Site, SiteSnapshot } from './types.ts';

/** Data access used by the Edge Functions. Implementations must not leak drafts publicly. */
export interface SiteRepository {
  getSite(siteId: string): Promise<Site | null>;
  getPagesWithSections(siteId: string): Promise<PageWithSections[]>;
  setPublished(siteId: string, snapshot: SiteSnapshot, publishedAt: string): Promise<Site>;
  setUnpublished(siteId: string): Promise<Site>;
  /** Returns only a published site's snapshot (never draft data, never owner_id). */
  getPublishedBySlug(slug: string): Promise<PublishedSiteRecord | null>;
  /** Cheap round-trip to the database; throws when unreachable. */
  ping(): Promise<void>;
}

const SITE_COLUMNS =
  'id, owner_id, name, slug, description, status, theme, published_snapshot, published_at, created_at, updated_at';
const PAGE_COLUMNS =
  'id, site_id, title, path, position, is_home, sections(id, page_id, kind, heading, body, position, visible, data)';

interface PostgrestErrorLike {
  message: string;
  code?: string;
}

function fail(operation: string, error: PostgrestErrorLike): never {
  throw new RepositoryError(`Database operation failed: ${operation}`, { cause: error });
}

/**
 * PostgREST-backed repository. Must be constructed with a service-role client: it runs
 * server-side only and enforces ownership in the handler (RLS is bypassed).
 */
export class SupabaseSiteRepository implements SiteRepository {
  constructor(private readonly client: SupabaseClient) {}

  async getSite(siteId: string): Promise<Site | null> {
    const { data, error } = await this.client
      .from('sites')
      .select(SITE_COLUMNS)
      .eq('id', siteId)
      .maybeSingle();
    if (error) fail('getSite', error);
    return (data as Site | null) ?? null;
  }

  async getPagesWithSections(siteId: string): Promise<PageWithSections[]> {
    const { data, error } = await this.client
      .from('pages')
      .select(PAGE_COLUMNS)
      .eq('site_id', siteId)
      .order('position', { ascending: true });
    if (error) fail('getPagesWithSections', error);
    return ((data ?? []) as PageWithSections[]).map((page) => ({
      ...page,
      sections: page.sections ?? [],
    }));
  }

  async setPublished(siteId: string, snapshot: SiteSnapshot, publishedAt: string): Promise<Site> {
    const { data, error } = await this.client
      .from('sites')
      .update({ status: 'published', published_snapshot: snapshot, published_at: publishedAt })
      .eq('id', siteId)
      .select(SITE_COLUMNS)
      .single();
    if (error) fail('setPublished', error);
    return data as Site;
  }

  async setUnpublished(siteId: string): Promise<Site> {
    const { data, error } = await this.client
      .from('sites')
      .update({ status: 'draft', published_snapshot: null, published_at: null })
      .eq('id', siteId)
      .select(SITE_COLUMNS)
      .single();
    if (error) fail('setUnpublished', error);
    return data as Site;
  }

  async getPublishedBySlug(slug: string): Promise<PublishedSiteRecord | null> {
    const { data, error } = await this.client
      .from('sites')
      .select('published_snapshot, published_at')
      .eq('slug', slug)
      .eq('status', 'published')
      .not('published_snapshot', 'is', null)
      .maybeSingle();
    if (error) fail('getPublishedBySlug', error);
    const row = data as
      | { published_snapshot: SiteSnapshot | null; published_at: string | null }
      | null;
    if (!row?.published_snapshot || !row.published_at) return null;
    return { snapshot: row.published_snapshot, publishedAt: row.published_at };
  }

  async ping(): Promise<void> {
    const { error } = await this.client.from('sites').select('id').limit(1);
    if (error) fail('ping', error);
  }
}
