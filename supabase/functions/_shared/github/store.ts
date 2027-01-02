import type { SupabaseClient } from '@supabase/supabase-js';
import { RepositoryError } from '../errors.ts';
import type { SiteFiles } from '../types.ts';
import type { GithubRepository } from './app.ts';

export interface GithubLink {
  siteId: string;
  installationId: number;
  repoId: number;
  repoName: string;
  lastSha: string | null;
  lastVersionId: string | null;
}

export interface SyncOutcome {
  /** idle: both sides match. waiting: tries again when PageZuri finishes. */
  status: 'idle' | 'waiting' | 'conflict' | 'error';
  message: string;
  repoName: string | null;
  sha: string | null;
  versionId: string | null;
}

export interface SyncStore {
  /** Null if the site isn't linked, or a sync is running (which then goes round again). */
  claim(siteId: string): Promise<string | null>;
  release(siteId: string, claimId: string, outcome: SyncOutcome): Promise<boolean>;
  getLink(siteId: string): Promise<GithubLink | null>;
  getCurrentVersion(siteId: string): Promise<{ id: string; number: number } | null>;
  getVersionFiles(versionId: string): Promise<SiteFiles>;
  importVersion(input: {
    siteId: string;
    expectedVersionId: string | null;
    files: SiteFiles;
    summary: string;
  }): Promise<{ status: 'ok'; id: string } | { status: 'busy' } | { status: 'changed' }>;
}

/** A repository to make once the person has signed in. */
export interface NewRepository {
  name: string;
  private: boolean;
  requestedAt: string;
}

export interface GithubStore extends SyncStore {
  startAuth(input: {
    ownerId: string;
    state: string;
    verifier: string;
    /** When undefined, the site and the new repository asked for stay as they were. */
    siteId?: string;
    create?: NewRepository;
  }): Promise<void>;
  /** Returns the sign-in under way and ends it, so a code can only be used once. */
  takeAuth(ownerId: string): Promise<
    | {
      state: string;
      verifier: string;
      startedAt: string;
      siteId: string | null;
      create: NewRepository | null;
    }
    | null
  >;
  saveConnection(ownerId: string, login: string, repositories: GithubRepository[]): Promise<void>;
  getConnection(ownerId: string): Promise<
    { repositories: GithubRepository[]; refreshedAt: string | null } | null
  >;
  /** False if the site or the repository is already linked. */
  createLink(siteId: string, repository: GithubRepository): Promise<boolean>;
  deleteLink(siteId: string): Promise<void>;
  findSiteByRepo(repoId: number, installationId: number): Promise<string | null>;
}

function unwrap<T>(operation: string, result: { data: unknown; error: unknown }): T {
  if (result.error) {
    throw new RepositoryError(`Database operation failed: ${operation}`, { cause: result.error });
  }
  return result.data as T;
}

/** Needs a service-role client. */
export class SupabaseGithubStore implements GithubStore {
  constructor(private readonly client: SupabaseClient) {}

  async claim(siteId: string): Promise<string | null> {
    return unwrap('claimSync', await this.client.rpc('claim_github_sync', { p_site_id: siteId }));
  }

  async release(siteId: string, claimId: string, outcome: SyncOutcome): Promise<boolean> {
    return unwrap(
      'releaseSync',
      await this.client.rpc('release_github_sync', {
        p_site_id: siteId,
        p_claim_id: claimId,
        p_status: outcome.status,
        p_message: outcome.message,
        p_repo_name: outcome.repoName,
        p_sha: outcome.sha,
        p_version_id: outcome.versionId,
      }),
    );
  }

  async getLink(siteId: string): Promise<GithubLink | null> {
    const row = unwrap<
      | {
        installation_id: number;
        repo_id: number;
        repo_name: string;
        last_sha: string | null;
        last_version_id: string | null;
      }
      | null
    >(
      'getLink',
      await this.client.from('github_links')
        .select('installation_id, repo_id, repo_name, last_sha, last_version_id')
        .eq('site_id', siteId).maybeSingle(),
    );
    return row && {
      siteId,
      installationId: row.installation_id,
      repoId: row.repo_id,
      repoName: row.repo_name,
      lastSha: row.last_sha,
      lastVersionId: row.last_version_id,
    };
  }

  async getCurrentVersion(siteId: string): Promise<{ id: string; number: number } | null> {
    const site = unwrap<{ current_version_id: string | null } | null>(
      'getCurrentVersion',
      await this.client.from('sites').select('current_version_id').eq('id', siteId).maybeSingle(),
    );
    if (!site?.current_version_id) return null;
    return unwrap(
      'getCurrentVersion',
      await this.client.from('site_versions').select('id, number')
        .eq('id', site.current_version_id).single(),
    );
  }

  async getVersionFiles(versionId: string): Promise<SiteFiles> {
    return unwrap<{ files: SiteFiles }>(
      'getVersionFiles',
      await this.client.from('site_versions').select('files').eq('id', versionId).single(),
    ).files;
  }

  async importVersion(
    input: Parameters<SyncStore['importVersion']>[0],
  ): ReturnType<SyncStore['importVersion']> {
    return unwrap(
      'importVersion',
      await this.client.rpc('import_github_version', {
        p_site_id: input.siteId,
        p_expected_version_id: input.expectedVersionId,
        p_files: input.files,
        p_summary: input.summary,
      }),
    );
  }

  async startAuth(input: Parameters<GithubStore['startAuth']>[0]): Promise<void> {
    unwrap(
      'startAuth',
      await this.client.from('github_connections').upsert({
        owner_id: input.ownerId,
        auth_state: input.state,
        auth_verifier: input.verifier,
        auth_started_at: new Date().toISOString(),
        ...(input.siteId ? { auth_site_id: input.siteId, auth_create: input.create ?? null } : {}),
      }),
    );
  }

  async takeAuth(ownerId: string): ReturnType<GithubStore['takeAuth']> {
    const row = unwrap<
      | {
        auth_state: string | null;
        auth_verifier: string | null;
        auth_started_at: string | null;
        auth_site_id: string | null;
        auth_create: NewRepository | null;
      }
      | null
    >(
      'takeAuth',
      await this.client.from('github_connections')
        .select('auth_state, auth_verifier, auth_started_at, auth_site_id, auth_create')
        .eq('owner_id', ownerId).maybeSingle(),
    );
    if (!row?.auth_state || !row.auth_verifier || !row.auth_started_at) return null;
    // Only one of two simultaneous requests gets to use it.
    const taken = unwrap<unknown[]>(
      'takeAuth',
      await this.client.from('github_connections')
        .update({ auth_state: null, auth_verifier: null, auth_create: null })
        .eq('owner_id', ownerId).eq('auth_state', row.auth_state).select('owner_id'),
    );
    return taken.length === 0 ? null : {
      state: row.auth_state,
      verifier: row.auth_verifier,
      startedAt: row.auth_started_at,
      siteId: row.auth_site_id,
      create: row.auth_create,
    };
  }

  async saveConnection(
    ownerId: string,
    login: string,
    repositories: GithubRepository[],
  ): Promise<void> {
    unwrap(
      'saveConnection',
      await this.client.from('github_connections')
        .update({ login, repositories, refreshed_at: new Date().toISOString() })
        .eq('owner_id', ownerId),
    );
  }

  async getConnection(ownerId: string): ReturnType<GithubStore['getConnection']> {
    const row = unwrap<{ repositories: GithubRepository[]; refreshed_at: string | null } | null>(
      'getConnection',
      await this.client.from('github_connections').select('repositories, refreshed_at')
        .eq('owner_id', ownerId).maybeSingle(),
    );
    return row && { repositories: row.repositories, refreshedAt: row.refreshed_at };
  }

  async createLink(siteId: string, repository: GithubRepository): Promise<boolean> {
    const { error } = await this.client.from('github_links').insert({
      site_id: siteId,
      installation_id: repository.installationId,
      repo_id: repository.id,
      repo_name: repository.name,
    });
    if (error?.code === '23505') return false;
    unwrap('createLink', { data: null, error });
    return true;
  }

  async deleteLink(siteId: string): Promise<void> {
    unwrap('deleteLink', await this.client.from('github_links').delete().eq('site_id', siteId));
  }

  async findSiteByRepo(repoId: number, installationId: number): Promise<string | null> {
    return unwrap<{ site_id: string } | null>(
      'findSiteByRepo',
      await this.client.from('github_links').select('site_id')
        .eq('repo_id', repoId).eq('installation_id', installationId).maybeSingle(),
    )?.site_id ?? null;
  }
}
