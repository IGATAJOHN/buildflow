import type { SupabaseClient } from '@supabase/supabase-js';
import { RepositoryError } from './errors.ts';
import type {
  ChatMessage,
  PageWithSections,
  PublishedSiteRecord,
  Site,
  SiteFiles,
  SiteSnapshot,
} from './types.ts';

/** Data access used by the Edge Functions. Implementations must not leak drafts publicly. */
export interface SiteRepository {
  getSite(siteId: string): Promise<Site | null>;
  getPagesWithSections(siteId: string): Promise<PageWithSections[]>;
  getVersionFiles(versionId: string): Promise<SiteFiles>;
  setPublished(siteId: string, snapshot: SiteSnapshot, publishedAt: string): Promise<Site>;
  setUnpublished(siteId: string): Promise<Site>;
  /** Returns only a published site's snapshot (never draft data, never owner_id). */
  getPublishedBySlug(slug: string): Promise<PublishedSiteRecord | null>;
  /** Cheap round-trip to the database; throws when unreachable. */
  ping(): Promise<void>;
}

export type StartedGeneration = { status: 'ok'; id: string } | { status: 'busy' } | {
  status: 'limit';
};

/** Data access for the AI builder. */
export interface BuilderRepository {
  getVersionFiles(versionId: string): Promise<SiteFiles>;
  /** The latest messages, oldest first. */
  getRecentMessages(siteId: string): Promise<ChatMessage[]>;
  startGeneration(input: {
    ownerId: string;
    siteId: string;
    message: string;
    ownerLimit: number;
    platformLimit: number;
  }): Promise<StartedGeneration>;
  finishGeneration(input: {
    id: string;
    succeeded: boolean;
    message: string;
    summary: string;
    files: SiteFiles | null;
    inputTokens: number;
    outputTokens: number;
  }): Promise<void>;
}

const SITE_COLUMNS =
  'id, owner_id, name, slug, description, status, theme, current_version_id, published_snapshot, published_at, created_at, updated_at';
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
export class SupabaseSiteRepository implements SiteRepository, BuilderRepository {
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

  async getVersionFiles(versionId: string): Promise<SiteFiles> {
    const { data, error } = await this.client
      .from('site_versions')
      .select('files')
      .eq('id', versionId)
      .single();
    if (error) fail('getVersionFiles', error);
    return (data as { files: SiteFiles }).files;
  }

  async getRecentMessages(siteId: string): Promise<ChatMessage[]> {
    const { data, error } = await this.client
      .from('chat_messages')
      .select('role, content')
      .eq('site_id', siteId)
      .order('created_at', { ascending: false })
      .limit(12);
    if (error) fail('getRecentMessages', error);
    return ((data ?? []) as ChatMessage[]).reverse();
  }

  async startGeneration(
    input: Parameters<BuilderRepository['startGeneration']>[0],
  ): Promise<StartedGeneration> {
    const { data, error } = await this.client.rpc('start_generation', {
      p_owner_id: input.ownerId,
      p_site_id: input.siteId,
      p_message: input.message,
      p_owner_limit: input.ownerLimit,
      p_platform_limit: input.platformLimit,
    });
    if (error) fail('startGeneration', error);
    return data as StartedGeneration;
  }

  async finishGeneration(
    input: Parameters<BuilderRepository['finishGeneration']>[0],
  ): Promise<void> {
    const { error } = await this.client.rpc('finish_generation', {
      p_generation_id: input.id,
      p_succeeded: input.succeeded,
      p_message: input.message,
      p_summary: input.summary,
      p_files: input.files,
      p_input_tokens: input.inputTokens,
      p_output_tokens: input.outputTokens,
    });
    if (error) fail('finishGeneration', error);
  }

  async ping(): Promise<void> {
    const { error } = await this.client.from('sites').select('id').limit(1);
    if (error) fail('ping', error);
  }
}
