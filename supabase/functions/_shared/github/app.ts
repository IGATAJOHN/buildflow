/** GitHub's API, called as a GitHub App. Nothing here stores a token. */
import { RepositoryError } from '../errors.ts';
import { PATH_PATTERN } from '../sitegen/protocol.ts';
import type { SiteFiles } from '../types.ts';

export interface GithubAppConfig {
  clientId: string;
  clientSecret: string;
  /** The app's name in its address: github.com/apps/<slug>. */
  slug: string;
  /** PEM file downloaded from GitHub. */
  privateKey: string;
}

export interface GithubRepository {
  id: number;
  installationId: number;
  name: string;
  private: boolean;
}

/** The app's installation on someone's own account. */
export interface GithubAccount {
  /** False until they accept the permission to create repositories. */
  canCreate: boolean;
  /** Makes an empty repository. Fails with a 422 GithubError if the name is taken. */
  createRepository(input: { name: string; private: boolean }): Promise<GithubRepository>;
}

/** One repository, as seen by the app. */
export interface GithubRepo {
  /** Current name and default branch. */
  describe(): Promise<{ id: number; name: string; branch: string }>;
  /** Latest commit, or null when the repository is empty. */
  getHead(branch: string): Promise<string | null>;
  /** The website files at the top level of a commit. Other files are left out. */
  readFiles(sha: string): Promise<SiteFiles>;
  /** Adds the first file to an empty repository. */
  createFirstFile(path: string, content: string, message: string): Promise<void>;
  /** Commits changes on top of `parent`. Returns null if someone else pushed first. */
  commit(input: {
    branch: string;
    parent: string;
    /** Null deletes the file. */
    changes: Record<string, string | null>;
    message: string;
  }): Promise<string | null>;
}

export interface GithubApp {
  authorizeUrl(input: { state: string; challenge: string; redirectUrl: string }): string;
  installUrl(): string;
  /** Finishes a sign-in: who it is, and which repositories they can write to through the app. */
  identify(input: { code: string; verifier: string; redirectUrl: string }): Promise<
    {
      login: string;
      repositories: GithubRepository[];
      /** Null if the app isn't installed on their own account. Works only while they sign in. */
      account: GithubAccount | null;
    }
  >;
  openRepo(link: { installationId: number; repoId: number; name: string }): Promise<GithubRepo>;
}

export class GithubError extends RepositoryError {
  constructor(readonly status: number, path: string, message: string) {
    super(`GitHub request failed (${status}): ${path}`, { cause: message });
  }
}

const API = 'https://api.github.com';
const MAX_PAGES = 5;
const MAX_FILE_BYTES = 500_000;

export function createGithubApp(
  config: GithubAppConfig,
  fetchFn: typeof fetch = fetch,
): GithubApp {
  const request = async (
    token: string,
    path: string,
    init: { method?: string; body?: unknown; raw?: boolean } = {},
  ) => {
    const res = await fetchFn(API + path, {
      method: init.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: init.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'PageZuri',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new GithubError(res.status, path, text.slice(0, 300));
    }
    return res;
  };
  // deno-lint-ignore no-explicit-any -- GitHub's JSON; only the fields used below matter.
  const json = async (...args: Parameters<typeof request>): Promise<any> =>
    await (await request(...args)).json();

  const listAll = async <T>(token: string, path: string, key: string): Promise<T[]> => {
    const items: T[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const batch = (await json(token, `${path}?per_page=100&page=${page}`))[key] as T[];
      items.push(...batch);
      if (batch.length < 100) break;
    }
    return items;
  };

  return {
    authorizeUrl({ state, challenge, redirectUrl }) {
      return `https://github.com/login/oauth/authorize?${new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: redirectUrl,
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
      })}`;
    },

    installUrl: () =>
      `https://github.com/apps/${encodeURIComponent(config.slug)}/installations/new`,

    async identify({ code, verifier, redirectUrl }) {
      const res = await fetchFn('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          code_verifier: verifier,
          redirect_uri: redirectUrl,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = await res.json().catch(() => null) as
        | { access_token?: string; error?: string }
        | null;
      // GitHub answers 200 with an `error` when the code is wrong or used.
      if (!body?.access_token) {
        throw new GithubError(res.status, 'access_token', body?.error ?? 'No details');
      }
      const token = body.access_token;
      const [user, installations] = await Promise.all([
        json(token, '/user'),
        listAll<{
          id: number;
          account?: { id: number };
          permissions?: { administration?: string };
        }>(token, '/user/installations', 'installations'),
      ]);
      const lists = await Promise.all(installations.map(async ({ id }) =>
        (await listAll<{
          id: number;
          full_name: string;
          private: boolean;
          archived?: boolean;
          permissions?: { push?: boolean };
        }>(token, `/user/installations/${id}/repositories`, 'repositories'))
          // The app may reach repositories this person can only read, and they mustn't write to those.
          .filter((repo) => repo.permissions?.push === true && !repo.archived)
          .map((repo) => ({
            id: repo.id,
            installationId: id,
            name: repo.full_name,
            private: repo.private,
          }))
      ));
      const own = installations.find(({ account }) => account?.id === user.id);
      return {
        login: String(user.login),
        repositories: lists.flat().sort((a, b) => a.name.localeCompare(b.name)),
        account: own
          ? {
            canCreate: own.permissions?.administration === 'write',
            async createRepository(input) {
              const repo = await json(token, '/user/repos', {
                method: 'POST',
                body: { name: input.name, private: input.private },
              });
              return {
                id: repo.id,
                installationId: own.id,
                name: repo.full_name,
                private: repo.private,
              };
            },
          }
          : null,
      };
    },

    async openRepo({ installationId, repoId, name }) {
      const jwt = await createAppJwt(config.clientId, config.privateKey);
      // Valid for one hour, and only for this repository's files.
      const { token } = await json(jwt, `/app/installations/${installationId}/access_tokens`, {
        method: 'POST',
        body: { repository_ids: [repoId], permissions: { contents: 'write' } },
      });
      // The name may be out of date, but this token opens one repository, so ask which it is.
      const { repositories } = await json(token, '/installation/repositories?per_page=100');
      const found = (repositories as { id: number; full_name: string; default_branch: string }[])
        .find((r) => r.id === repoId);
      if (!found) throw new GithubError(404, name, 'Repository not found');
      const repo = `/repos/${found.full_name}`;

      return {
        describe: () =>
          Promise.resolve({ id: found.id, name: found.full_name, branch: found.default_branch }),

        async getHead(branch) {
          try {
            return (await json(token, `${repo}/git/ref/heads/${encodeURI(branch)}`)).object.sha;
          } catch (err) {
            // An empty repository has no branch yet.
            if (err instanceof GithubError && (err.status === 404 || err.status === 409)) {
              return null;
            }
            throw err;
          }
        },

        async readFiles(sha) {
          const { tree } = await json(token, `${repo}/git/trees/${sha}`);
          const files =
            (tree as { path: string; mode: string; type: string; sha: string; size?: number }[])
              .filter((f) => f.type === 'blob' && f.mode !== '120000' && PATH_PATTERN.test(f.path));
          if (
            files.reduce((sum, f) => sum + (f.size ?? 0), 0) > MAX_FILE_BYTES || files.length > 50
          ) {
            throw new TooLargeError();
          }
          return Object.fromEntries(
            await Promise.all(files.map(async (f) => [
              f.path,
              await (await request(token, `${repo}/git/blobs/${f.sha}`, { raw: true })).text(),
            ])),
          );
        },

        async createFirstFile(path, content, message) {
          await request(token, `${repo}/contents/${path}`, {
            method: 'PUT',
            body: { message, content: toBase64(new TextEncoder().encode(content)) },
          });
        },

        async commit({ branch, parent, changes, message }) {
          const { tree: base } = await json(token, `${repo}/git/commits/${parent}`);
          const tree = await json(token, `${repo}/git/trees`, {
            method: 'POST',
            body: {
              base_tree: base.sha,
              tree: Object.entries(changes).map(([path, content]) => ({
                path,
                mode: '100644',
                type: 'blob',
                ...(content === null ? { sha: null } : { content }),
              })),
            },
          });
          const { sha } = await json(token, `${repo}/git/commits`, {
            method: 'POST',
            body: { message, tree: tree.sha, parents: [parent] },
          });
          try {
            await request(token, `${repo}/git/refs/heads/${encodeURI(branch)}`, {
              method: 'PATCH',
              body: { sha, force: false },
            });
          } catch (err) {
            if (
              err instanceof GithubError && err.status === 422 &&
              /fast.forward/i.test(String(err.cause))
            ) return null;
            throw err;
          }
          return sha;
        },
      };
    },
  };
}

/** The repository's website files are bigger than a PageZuri site can be. */
export class TooLargeError extends Error {}

/** Proves to GitHub that this is the app itself. Valid for 9 minutes (GitHub allows 10). */
export async function createAppJwt(
  clientId: string,
  pem: string,
  now = Math.floor(Date.now() / 1000),
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(pem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const part = (value: unknown) => toBase64Url(new TextEncoder().encode(JSON.stringify(value)));
  const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${
    part({ iss: clientId, iat: now - 60, exp: now + 540 })
  }`;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${toBase64Url(new Uint8Array(signature))}`;
}

/** GitHub's keys are PKCS#1 ("BEGIN RSA PRIVATE KEY"), but the platform only reads PKCS#8. */
function pemToPkcs8(pem: string): Uint8Array<ArrayBuffer> {
  const text = pem.replaceAll('\\n', '\n');
  const der = Uint8Array.from(
    atob(text.replace(/-----[^-]+-----/g, '').replace(/\s/g, '')),
    (c) => c.charCodeAt(0),
  );
  if (!text.includes('BEGIN RSA PRIVATE KEY')) return der;
  const wrap = (tag: number, body: Uint8Array): Uint8Array => {
    const size: number[] = [];
    for (let n = body.length; n > 0; n >>= 8) size.unshift(n & 255);
    const length = body.length < 128 ? [body.length] : [0x80 | size.length, ...size];
    return Uint8Array.from([tag, ...length, ...body]);
  };
  // version 0, then the rsaEncryption identifier, then the key itself.
  const prefix = [2, 1, 0, 48, 13, 6, 9, 42, 134, 72, 134, 247, 13, 1, 1, 1, 5, 0];
  return Uint8Array.from(wrap(48, Uint8Array.from([...prefix, ...wrap(4, der)])));
}

export function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

export function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
