import type { Logger } from '../http.ts';
import { MAX_FILES, MAX_TOTAL_BYTES } from '../sitegen/protocol.ts';
import type { SiteFiles } from '../types.ts';
import { type GithubApp, GithubError, TooLargeError } from './app.ts';
import type { GithubLink, SyncOutcome, SyncStore } from './store.ts';

/** Whose copy to keep for files that were changed on both sides. */
export type Preference = 'github' | 'pagezuri';

export interface SyncDeps {
  /** Null until the GitHub App is configured. */
  github: GithubApp | null;
  store: SyncStore;
  logger: Logger;
}

const MAX_ROUNDS = 5;

/**
 * Makes a site and its repository the same again, in whichever direction is needed. Does nothing for
 * sites that aren't linked. The outcome is stored on the link; this never throws.
 */
export async function syncSite(
  deps: SyncDeps,
  siteId: string,
  preference?: Preference,
): Promise<void> {
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const claimId = await deps.store.claim(siteId);
      if (!claimId) return;
      let outcome: SyncOutcome;
      try {
        outcome = await reconcile(deps, siteId, round === 0 ? preference : undefined);
      } catch (err) {
        logFailure(deps.logger, siteId, err);
        outcome = failed(describe(err));
      }
      if (!await deps.store.release(siteId, claimId, outcome)) return;
    }
  } catch (err) {
    logFailure(deps.logger, siteId, err);
  }
}

async function reconcile(
  { github, store }: SyncDeps,
  siteId: string,
  preference?: Preference,
): Promise<SyncOutcome> {
  const link = await store.getLink(siteId);
  if (!github || !link) return failed('GitHub isn’t set up yet.');
  const repo = await github.openRepo({
    installationId: link.installationId,
    repoId: link.repoId,
    name: link.repoName,
  });
  const { name: repoName, branch } = await repo.describe();
  const base = await baseFiles(store, link);

  // Someone may push or edit while this runs, in which case it starts over from the new state.
  for (let attempt = 0; attempt < 4; attempt++) {
    const [version, head] = await Promise.all([
      store.getCurrentVersion(siteId),
      repo.getHead(branch),
    ]);
    const inSync = (sha: string | null, versionId: string | null): SyncOutcome => ({
      status: 'idle',
      message: '',
      repoName,
      sha,
      versionId,
    });
    if (head && head === link.lastSha && version && version.id === link.lastVersionId) {
      return inSync(head, version.id);
    }
    const local = version ? await store.getVersionFiles(version.id) : {};
    if (!head) {
      if (!local['index.html']) return inSync(null, null);
      await repo.createFirstFile('index.html', local['index.html'], 'Add site from PageZuri');
      continue;
    }

    const remote = await repo.readFiles(head);
    const { files, conflicts } = mergeFiles({ base, local, remote, preference });
    if (conflicts.length > 0) {
      return {
        status: 'conflict',
        message: `Changed in both places: ${conflicts.join(', ')}.`,
        repoName,
        sha: null,
        versionId: null,
      };
    }
    if (Object.keys(files).length === 0) return inSync(head, null);
    const problem = findProblem(files);
    if (problem) return { ...failed(problem), repoName };

    let versionId = version?.id ?? null;
    if (!same(files, local)) {
      const saved = await store.importVersion({
        siteId,
        expectedVersionId: versionId,
        files,
        summary: `From GitHub (${head.slice(0, 7)})`,
      });
      if (saved.status === 'changed') continue;
      if (saved.status === 'busy') {
        return {
          status: 'waiting',
          message: 'Changes from GitHub will come in when PageZuri finishes.',
          repoName,
          sha: null,
          versionId: null,
        };
      }
      versionId = saved.id;
    }
    if (same(files, remote)) return inSync(head, versionId);

    const changes: Record<string, string | null> = {};
    for (const path of new Set([...Object.keys(files), ...Object.keys(remote)])) {
      if (files[path] !== remote[path]) changes[path] = files[path] ?? null;
    }
    const sha = await repo.commit({
      branch,
      parent: head,
      changes,
      message: `Update from PageZuri${version ? ` (version ${version.number})` : ''}`,
    });
    if (sha) return inSync(sha, versionId);
  }
  return { ...failed('The site kept changing while it was syncing. Try again.'), repoName };
}

/** The files both sides last had in common. */
async function baseFiles(store: SyncStore, link: GithubLink): Promise<SiteFiles> {
  return link.lastVersionId ? await store.getVersionFiles(link.lastVersionId) : {};
}

/** Takes each file from the side that changed it. Files changed differently on both conflict. */
export function mergeFiles(input: {
  base: SiteFiles;
  local: SiteFiles;
  remote: SiteFiles;
  preference?: Preference;
}): { files: SiteFiles; conflicts: string[] } {
  const { base, local, remote, preference } = input;
  const files: SiteFiles = {};
  const conflicts: string[] = [];
  for (const path of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    let content: string | undefined;
    if (local[path] === remote[path] || remote[path] === base[path]) content = local[path];
    else if (local[path] === base[path]) content = remote[path];
    else if (preference) content = (preference === 'github' ? remote : local)[path];
    else conflicts.push(path);
    if (content !== undefined) files[path] = content;
  }
  return { files, conflicts: conflicts.sort() };
}

function findProblem(files: SiteFiles): string | null {
  if (!files['index.html']?.trim()) {
    return 'The repository needs an index.html file at the top level.';
  }
  if (Object.keys(files).length > MAX_FILES) {
    return `A site can have up to ${MAX_FILES} HTML, CSS and JavaScript files at the top level.`;
  }
  if (Object.values(files).reduce((sum, f) => sum + f.length, 0) > MAX_TOTAL_BYTES) {
    return TOO_LARGE;
  }
  // The database can't store this character. It only appears in files that aren't really text.
  if (Object.values(files).some((f) => f.includes('\0'))) {
    return 'One of the files in the repository isn’t a text file.';
  }
  return null;
}

const TOO_LARGE = 'The website files in the repository are too large.';

function same(a: SiteFiles, b: SiteFiles): boolean {
  const paths = Object.keys(a);
  return paths.length === Object.keys(b).length && paths.every((path) => a[path] === b[path]);
}

function failed(message: string): SyncOutcome {
  return { status: 'error', message, repoName: null, sha: null, versionId: null };
}

function describe(err: unknown): string {
  if (err instanceof TooLargeError) return TOO_LARGE;
  if (err instanceof GithubError) {
    if ([401, 403, 404, 422].includes(err.status)) {
      return 'GitHub didn’t allow this. Check that PageZuri can still use this repository, ' +
        'and that its main branch accepts direct changes.';
    }
    return 'GitHub isn’t responding right now. Try again in a few minutes.';
  }
  return 'Something went wrong while syncing. Try again.';
}

function logFailure(logger: Logger, siteId: string, err: unknown): void {
  logger({
    level: 'error',
    msg: 'github sync failed',
    siteId,
    error: err instanceof Error
      ? { name: err.name, message: err.message, cause: String(err.cause ?? '') }
      : String(err),
  });
}
