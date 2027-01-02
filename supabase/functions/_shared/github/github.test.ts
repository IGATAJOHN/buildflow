import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import { generateKeyPairSync } from 'node:crypto';
import { createHandler as createWebhook } from '../../github-webhook/handler.ts';
import { createHandler } from '../../github/handler.ts';
import {
  captureLogs,
  FakeAuthVerifier,
  InMemorySiteRepository,
  makeSite,
  OTHER_USER_ID,
  OWNER_ID,
  SITE_ID,
} from '../test_utils.ts';
import type { SiteFiles } from '../types.ts';
import { createGithubApp, type GithubRepository } from './app.ts';
import type { GithubLink, GithubStore, SyncOutcome } from './store.ts';
import { mergeFiles, syncSite } from './sync.ts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
/** The format GitHub hands out. */
const PEM = privateKey.export({ type: 'pkcs1', format: 'pem' }) as string;

/** Enough of GitHub's API to hold one repository. */
class FakeGithub {
  commits = new Map<string, { files: SiteFiles; parent?: string; message: string }>();
  trees = new Map<string, SiteFiles>();
  blobs = new Map<string, string>();
  head: string | null = null;
  name = 'morgan/bakery';
  calls: string[] = [];
  /** Runs once, just before the branch moves, to stand for someone pushing at that moment. */
  beforeMove?: () => void;
  refuse?: number;
  /** The app's installation on the person's own account. */
  installed = true;
  administration?: string = 'write';
  takenName = 'taken';
  created?: { name: string; private: boolean };
  /** How many times GitHub says it can't open the repository yet. */
  notReady = 0;
  lastJwt = '';
  #n = 0;
  id = (kind: string) => `${kind}${++this.#n}`;

  push(files: SiteFiles, message = 'dev') {
    const sha = this.id('commit');
    this.commits.set(sha, { files, message, parent: this.head ?? undefined });
    this.head = sha;
  }
  get files() {
    return this.head ? this.commits.get(this.head)!.files : {};
  }

  fetch = ((input, init) => Promise.resolve(this.respond(input, init))) as typeof fetch;

  respond(input: string | URL | Request, init: RequestInit = {}): Response {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    const path = url.pathname;
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const token = new Headers(init.headers).get('Authorization')?.slice(7);
    this.calls.push(`${method} ${path}`);
    const reply = (value: unknown, status = 200) =>
      new Response(typeof value === 'string' ? value : JSON.stringify(value), { status });
    if (this.refuse) return reply({ message: 'no' }, this.refuse);

    if (path === '/login/oauth/access_token') {
      return body.code === 'good' && body.code_verifier && body.client_secret === 'secret'
        ? reply({ access_token: 'user-token' })
        : reply({ error: 'bad_verification_code' });
    }
    if (path === '/user') return reply({ id: 1, login: 'morgan' });
    if (path === '/user/installations') {
      const { administration } = this;
      return reply({
        installations: [{
          id: 5,
          account: { id: this.installed ? 1 : 2 },
          permissions: { contents: 'write', administration },
        }],
      });
    }
    if (path === '/user/repos') {
      assertEquals([method, token], ['POST', 'user-token']);
      if (body.name === this.takenName) {
        return reply({ errors: [{ message: 'name already exists on this account' }] }, 422);
      }
      this.created = body;
      this.name = `morgan/${body.name}`;
      return reply({ id: 7, full_name: this.name, private: body.private }, 201);
    }
    if (path === '/user/installations/5/repositories') {
      const repo = (id: number, push: boolean, archived = false) => ({
        id,
        full_name: id === 7 ? this.name : `org/repo-${id}`,
        private: true,
        archived,
        permissions: { push },
      });
      return reply({ repositories: [repo(8, false), repo(7, true), repo(9, true, true)] });
    }
    if (path === '/app/installations/5/access_tokens') {
      this.lastJwt = token!;
      if (this.notReady-- > 0) return reply({ message: 'not accessible' }, 422);
      assertEquals(body, { repository_ids: [7], permissions: { contents: 'write' } });
      return reply({ token: 'repo-token' }, 201);
    }
    assertEquals(token, 'repo-token');
    if (path === '/installation/repositories') {
      return reply({ repositories: [{ id: 7, full_name: this.name, default_branch: 'main' }] });
    }
    const root = `/repos/${this.name}`;
    assert(path.startsWith(root), path);
    const [, area, kind, id] = path.slice(root.length).split('/');
    if (area === 'contents') {
      this.push({
        [kind]: new TextDecoder().decode(
          Uint8Array.from(atob(body.content), (c) => c.charCodeAt(0)),
        ),
      });
      return reply({}, 201);
    }
    if (kind === 'ref') {
      return this.head
        ? reply({ object: { sha: this.head } })
        : reply({ message: 'Git Repository is empty.' }, 409);
    }
    if (kind === 'trees' && method === 'GET') {
      const tree = Object.entries(this.commits.get(id)!.files).map(([file, text]) => {
        const sha = this.id('blob');
        this.blobs.set(sha, text);
        return { path: file, mode: '100644', type: 'blob', sha, size: text.length };
      });
      return reply({ tree: [...tree, { path: 'docs', mode: '040000', type: 'tree', sha: 'x' }] });
    }
    if (kind === 'blobs') return reply(this.blobs.get(id)!);
    if (kind === 'commits' && method === 'GET') return reply({ tree: { sha: `tree-of-${id}` } });
    if (kind === 'trees') {
      const files = { ...this.commits.get(body.base_tree.replace('tree-of-', ''))!.files };
      for (const entry of body.tree) {
        if (entry.sha === null) {
          assert(entry.path in files, 'GitHub refuses to delete a missing file');
          delete files[entry.path];
        } else files[entry.path] = entry.content;
      }
      const sha = this.id('tree');
      this.trees.set(sha, files);
      return reply({ sha }, 201);
    }
    if (kind === 'commits') {
      const sha = this.id('commit');
      this.commits.set(sha, {
        files: this.trees.get(body.tree)!,
        parent: body.parents[0],
        message: body.message,
      });
      return reply({ sha }, 201);
    }
    if (kind === 'refs') {
      this.beforeMove?.();
      this.beforeMove = undefined;
      assertEquals(body.force, false);
      if (this.commits.get(body.sha)!.parent !== this.head) {
        return reply({ message: 'Update is not a fast forward' }, 422);
      }
      this.head = body.sha;
      return reply({});
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  }
}

class FakeStore implements GithubStore {
  link: GithubLink | null = null;
  outcome: SyncOutcome | null = null;
  versions: { id: string; number: number; files: SiteFiles }[] = [];
  generating = false;
  claimed = false;
  pending = false;
  auth: Awaited<ReturnType<GithubStore['takeAuth']>> = null;
  connection: Awaited<ReturnType<GithubStore['getConnection']>> = null;
  taken = false;

  save(files: SiteFiles) {
    const number = this.versions.length + 1;
    this.versions.push({ id: `v${number}`, number, files });
    return `v${number}`;
  }
  get files() {
    return this.versions.at(-1)?.files;
  }
  claim() {
    if (!this.link) return Promise.resolve(null);
    if (this.claimed) {
      this.pending = true;
      return Promise.resolve(null);
    }
    this.claimed = true;
    this.pending = false;
    return Promise.resolve('claim');
  }
  release(_site: string, _claim: string, outcome: SyncOutcome) {
    this.claimed = false;
    this.outcome = outcome;
    if (this.link && outcome.status === 'idle') {
      this.link = { ...this.link, lastSha: outcome.sha, lastVersionId: outcome.versionId };
    }
    return Promise.resolve(this.pending);
  }
  getLink = () => Promise.resolve(this.link);
  getCurrentVersion = () => Promise.resolve(this.versions.at(-1) ?? null);
  getVersionFiles = (id: string) => Promise.resolve(this.versions.find((v) => v.id === id)!.files);
  importVersion(input: { expectedVersionId: string | null; files: SiteFiles }) {
    if (this.generating) return Promise.resolve({ status: 'busy' as const });
    if ((this.versions.at(-1)?.id ?? null) !== input.expectedVersionId) {
      return Promise.resolve({ status: 'changed' as const });
    }
    return Promise.resolve({ status: 'ok' as const, id: this.save(input.files) });
  }
  startAuth(input: Parameters<GithubStore['startAuth']>[0]) {
    this.auth = {
      state: input.state,
      verifier: input.verifier,
      startedAt: new Date().toISOString(),
      siteId: input.siteId ?? this.auth?.siteId ?? null,
      create: (input.siteId ? input.create : this.auth?.create) ?? null,
    };
    return Promise.resolve();
  }
  takeAuth() {
    const auth = this.auth;
    this.auth = null;
    return Promise.resolve(auth);
  }
  saveConnection(_owner: string, _login: string, repositories: GithubRepository[]) {
    this.connection = { repositories, refreshedAt: new Date().toISOString() };
    return Promise.resolve();
  }
  getConnection = () => Promise.resolve(this.connection);
  createLink(siteId: string, repo: GithubRepository) {
    if (this.taken) return Promise.resolve(false);
    this.link = {
      siteId,
      installationId: repo.installationId,
      repoId: repo.id,
      repoName: repo.name,
      lastSha: null,
      lastVersionId: null,
    };
    return Promise.resolve(true);
  }
  deleteLink() {
    this.link = null;
    return Promise.resolve();
  }
  findSiteByRepo = (repoId: number, installationId: number) =>
    Promise.resolve(repoId === 7 && installationId === 5 && this.link ? SITE_ID : null);
}

const REPO: GithubRepository = {
  id: 7,
  installationId: 5,
  name: 'morgan/bakery',
  private: true,
};

function setup(options: { site?: SiteFiles; repo?: SiteFiles; linked?: boolean } = {}) {
  const hub = new FakeGithub();
  const store = new FakeStore();
  if (options.site) store.save(options.site);
  if (options.repo) hub.push(options.repo);
  if (options.linked !== false) store.createLink(SITE_ID, REPO);
  const github = createGithubApp({
    clientId: 'client',
    clientSecret: 'secret',
    slug: 'pagezuri',
    privateKey: PEM.replaceAll('\n', '\\n'),
  }, hub.fetch);
  const logs = captureLogs();
  const deps = { github, store, logger: logs.logger };
  const sync = (prefer?: 'github' | 'pagezuri') => syncSite(deps, SITE_ID, prefer);
  return { hub, store, deps, sync, logs };
}

const HOME = { 'index.html': '<h1>Ẹ káàbọ̀ 🍞</h1>', 'style.css': 'h1{}' };

Deno.test('github: signs in to GitHub as the app with a key in GitHub’s format', async () => {
  const { hub, sync } = setup({ site: HOME });
  await sync();
  const [head, claims, signature] = hub.lastJwt.split('.');
  const decode = (text: string) => atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  const { iss, iat, exp } = JSON.parse(decode(claims));
  assertEquals(iss, 'client');
  assertEquals(exp - iat, 600);
  const key = await crypto.subtle.importKey(
    'spki',
    new Uint8Array(publicKey.export({ type: 'spki', format: 'der' })),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  assert(
    await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      Uint8Array.from(decode(signature), (c) => c.charCodeAt(0)),
      new TextEncoder().encode(`${head}.${claims}`),
    ),
  );
});

Deno.test('github sync: fills an empty repository, then does nothing until something changes', async () => {
  const { hub, store, sync } = setup({ site: HOME });
  await sync();
  assertEquals(hub.files, HOME);
  assertEquals(store.outcome?.status, 'idle');
  assertEquals(store.versions.length, 1);
  const head = hub.head;
  hub.calls = [];
  await sync();
  assertEquals(hub.head, head);
  assert(!hub.calls.some((call) => call.includes('/git/trees')));
});

Deno.test('github sync: imports a repository into a new site', async () => {
  const { hub, store, sync } = setup({ repo: { ...HOME, 'README.md': 'hi' } });
  const head = hub.head;
  await sync();
  assertEquals(store.files, HOME);
  assertEquals(hub.head, head);
});

Deno.test('github sync: sends new versions, deletes removed pages and leaves other files alone', async () => {
  const { hub, store, sync } = setup({
    site: { ...HOME, 'about.html': 'about' },
    repo: { 'README.md': 'hi' },
  });
  await sync();
  store.save({ ...HOME, 'style.css': 'h1{color:red}' });
  await sync();
  assertEquals(hub.files, { ...HOME, 'style.css': 'h1{color:red}', 'README.md': 'hi' });
  assertEquals(hub.commits.get(hub.head!)!.message, 'Update from PageZuri (version 2)');
});

Deno.test('github sync: brings in pushes, including deleted files', async () => {
  const { hub, store, sync } = setup({ site: { ...HOME, 'about.html': 'about' } });
  await sync();
  hub.push({ ...HOME, 'index.html': 'edited' });
  await sync();
  assertEquals(store.files, { ...HOME, 'index.html': 'edited' });
  assertEquals(store.versions.length, 2);
  // A commit that doesn't touch website files makes no version.
  hub.push({ ...hub.files, 'README.md': 'new' });
  await sync();
  assertEquals(store.versions.length, 2);
});

Deno.test('github sync: combines changes to different files', async () => {
  const { hub, store, sync } = setup({ site: HOME });
  await sync();
  hub.push({ ...HOME, 'style.css': 'theirs' });
  store.save({ ...HOME, 'index.html': 'ours' });
  await sync();
  const both = { 'index.html': 'ours', 'style.css': 'theirs' };
  assertEquals(store.files, both);
  assertEquals(hub.files, both);
});

Deno.test('github sync: asks when the same file changed on both sides, and keeps the chosen copy', async () => {
  for (const [prefer, kept] of [['github', 'theirs'], ['pagezuri', 'ours']] as const) {
    const { hub, store, sync } = setup({ site: HOME });
    await sync();
    hub.push({ ...HOME, 'index.html': 'theirs' });
    store.save({ ...HOME, 'index.html': 'ours' });
    await sync();
    assertEquals(store.outcome?.status, 'conflict');
    assertStringIncludes(store.outcome!.message, 'index.html');
    assertEquals([store.files!['index.html'], hub.files['index.html']], ['ours', 'theirs']);
    await sync(prefer);
    assertEquals(store.outcome?.status, 'idle');
    assertEquals([store.files!['index.html'], hub.files['index.html']], [kept, kept]);
  }
});

Deno.test('github sync: starts over when someone pushes at the same moment', async () => {
  const { hub, store, sync } = setup({ site: HOME });
  await sync();
  store.save({ ...HOME, 'index.html': 'ours' });
  hub.beforeMove = () => hub.push({ ...HOME, 'style.css': 'theirs' });
  await sync();
  assertEquals(hub.files, { 'index.html': 'ours', 'style.css': 'theirs' });
  assertEquals(store.files, hub.files);
});

Deno.test('github sync: waits while PageZuri is working, then merges', async () => {
  const { hub, store, sync } = setup({ site: HOME });
  await sync();
  hub.push({ ...HOME, 'style.css': 'theirs' });
  store.generating = true;
  await sync();
  assertEquals(store.outcome?.status, 'waiting');
  store.generating = false;
  store.save({ ...HOME, 'index.html': 'ours' });
  await sync();
  assertEquals(store.files, { 'index.html': 'ours', 'style.css': 'theirs' });
});

Deno.test('github sync: a second request makes the running sync go round again', async () => {
  const { hub, store, sync } = setup({ site: HOME });
  await sync();
  store.save({ ...HOME, 'index.html': 'v2' });
  hub.beforeMove = () => {
    store.save({ ...HOME, 'index.html': 'v3' });
    void sync();
  };
  await sync();
  assertEquals(hub.files['index.html'], 'v3');
});

Deno.test('github sync: reports repositories that can’t be a site and changes nothing', async () => {
  const cases: [SiteFiles, string][] = [
    [{ 'style.css': 'x' }, 'index.html'],
    [
      Object.fromEntries([...Array(13)].map((_, i) => [i ? `p${i}.html` : 'index.html', 'x'])),
      'up to 12',
    ],
    [{ 'index.html': 'x'.repeat(500_001) }, 'too large'],
    [{ 'index.html': 'a\0b' }, 'text file'],
  ];
  for (const [repo, text] of cases) {
    const { store, sync } = setup({ repo });
    await sync();
    assertEquals(store.outcome?.status, 'error');
    assertStringIncludes(store.outcome!.message, text);
    assertEquals(store.versions.length, 0);
  }
});

Deno.test('github sync: explains refusals and outages, and logs no secrets', async () => {
  for (const [status, text] of [[404, 'can still use'], [503, 'isn’t responding']] as const) {
    const { hub, store, sync, logs } = setup({ site: HOME });
    hub.refuse = status;
    await sync();
    assertStringIncludes(store.outcome!.message, text);
    const log = JSON.stringify(logs);
    assert(!log.includes('PRIVATE KEY') && !log.includes('repo-token'));
  }
});

Deno.test('mergeFiles: treats a page deleted on one side and edited on the other as a conflict', () => {
  const base = { 'a.html': '1', 'b.html': '1' };
  const input = { base, local: { 'b.html': '1' }, remote: { 'a.html': '2', 'b.html': '1' } };
  assertEquals(mergeFiles(input).conflicts, ['a.html']);
  assertEquals(mergeFiles({ ...input, preference: 'pagezuri' }).files, { 'b.html': '1' });
});

function api(options: Parameters<typeof setup>[0] = {}, configured = true) {
  const base = setup({ linked: false, ...options });
  const handler = createHandler({
    ...base.deps,
    github: configured ? base.deps.github : null,
    repository: new InMemorySiteRepository([makeSite()]),
    auth: new FakeAuthVerifier({ owner: { id: OWNER_ID }, other: { id: OTHER_USER_ID } }),
    appUrl: 'https://app.test',
    allowedOrigin: '*',
    pause: () => Promise.resolve(),
  });
  const call = async (body: unknown, token: string | null = 'owner') => {
    const res = await handler(
      new Request('http://localhost/github', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { ...base, call };
}

Deno.test('github: connects, lists only writable repositories, links and syncs', async () => {
  const { call, store, hub } = api({ site: HOME });
  const { body } = await call({ action: 'connect', siteId: SITE_ID });
  const url = new URL(body.url);
  assertEquals(url.origin + url.pathname, 'https://github.com/login/oauth/authorize');
  assertEquals(url.searchParams.get('redirect_uri'), 'https://app.test/github');
  assertEquals(url.searchParams.get('code_challenge_method'), 'S256');
  const state = url.searchParams.get('state')!;

  assertEquals((await call({ action: 'finish', code: 'good', state })).body, { siteId: SITE_ID });
  assertEquals(store.connection?.repositories, [REPO]);
  assertEquals((await call({ action: 'link', siteId: SITE_ID, repoId: 8 })).status, 404);
  assertEquals((await call({ action: 'link', siteId: SITE_ID, repoId: 7 })).status, 200);
  assertEquals(hub.files, HOME);
  await call({ action: 'unlink', siteId: SITE_ID });
  assertEquals(store.link, null);
});

/** Signs in the way the web app does, asking for a new repository. */
async function createRepo(
  call: ReturnType<typeof api>['call'],
  create = { name: 'my-site', private: true },
) {
  const { body } = await call({ action: 'connect', siteId: SITE_ID, create });
  const state = new URL(body.url).searchParams.get('state')!;
  return (await call({ action: 'finish', code: 'good', state })).body;
}

Deno.test('github: creates a repository for a site, links it and fills it', async () => {
  const { call, store, hub } = api({ site: HOME });
  hub.notReady = 2;
  assertEquals(await createRepo(call), { siteId: SITE_ID });
  assertEquals(hub.created, { name: 'my-site', private: true });
  assertEquals(store.link?.repoName, 'morgan/my-site');
  assertEquals(hub.files, HOME);
  assertEquals(store.connection?.repositories.at(-1)?.name, 'morgan/my-site');
});

Deno.test('github: has the app installed first, then creates the repository', async () => {
  const { call, store, hub } = api({ site: HOME });
  hub.installed = false;
  assertEquals(await createRepo(call), {
    siteId: SITE_ID,
    url: 'https://github.com/apps/pagezuri/installations/new',
  });
  assertEquals(hub.created, undefined);
  hub.installed = true;
  const { body } = await call({ action: 'connect' });
  const state = new URL(body.url).searchParams.get('state')!;
  assertEquals((await call({ action: 'finish', code: 'good', state })).body, { siteId: SITE_ID });
  assertEquals(store.link?.repoName, 'morgan/my-site');
});

Deno.test('github: explains why a repository couldn’t be created', async () => {
  const cases: [(base: ReturnType<typeof api>) => void, string, boolean][] = [
    [({ hub }) => hub.takenName = 'my-site', 'already have a repository called my-site', false],
    [({ hub }) => hub.administration = undefined, 'accept the new permission', false],
    [({ store }) => void store.createLink(SITE_ID, REPO), 'already linked', false],
    [({ hub }) => hub.notReady = 9, 'can’t use it yet', true],
  ];
  for (const [arrange, text, created] of cases) {
    const base = api({ site: HOME });
    arrange(base);
    const { siteId, problem } = await createRepo(base.call);
    assertEquals(siteId, SITE_ID);
    assertStringIncludes(problem, text);
    assertEquals(Boolean(base.hub.created), created);
  }
});

Deno.test('github: creates nothing for old, replaced or invalid requests', async () => {
  const { call, store, hub } = api({ site: HOME });
  const create = { name: 'my-site', private: true };
  const finish = async (url: string) =>
    await call({
      action: 'finish',
      code: 'good',
      state: new URL(url).searchParams.get('state')!,
    });
  await call({ action: 'connect', siteId: SITE_ID, create });
  store.auth!.create!.requestedAt = new Date(Date.now() - 16 * 60_000).toISOString();
  await finish((await call({ action: 'connect' })).body.url);
  await call({ action: 'connect', siteId: SITE_ID, create });
  await finish((await call({ action: 'connect', siteId: SITE_ID })).body.url);
  assertEquals(hub.created, undefined);

  for (const name of ['', '..', 'a b', 'a/b', 'site.git', 'x'.repeat(101)]) {
    const body = { action: 'connect', siteId: SITE_ID, create: { name, private: true } };
    assertEquals((await call(body)).status, 422, name);
  }
  assertEquals((await call({ action: 'connect', create })).status, 422);
  assertEquals((await call({ action: 'connect', siteId: SITE_ID, create }, 'other')).status, 403);
});

Deno.test('github: refuses forged, reused, expired and failed sign-ins', async () => {
  const { call, store } = api();
  const start = async () =>
    new URL((await call({ action: 'connect' })).body.url).searchParams.get('state')!;
  await start();
  assertEquals((await call({ action: 'finish', code: 'good', state: 'forged' })).status, 422);
  let state = await start();
  await call({ action: 'finish', code: 'good', state });
  assertEquals((await call({ action: 'finish', code: 'good', state })).status, 422);
  state = await start();
  store.auth!.startedAt = new Date(Date.now() - 16 * 60_000).toISOString();
  assertEquals((await call({ action: 'finish', code: 'good', state })).status, 422);
  state = await start();
  assertEquals((await call({ action: 'finish', code: 'bad', state })).status, 422);
});

Deno.test('github: only the owner can use a site, and an old repository list must be refreshed', async () => {
  const { call, store } = api();
  store.connection = { repositories: [REPO], refreshedAt: new Date().toISOString() };
  const link = { action: 'link', siteId: SITE_ID, repoId: 7 };
  for (
    const body of [link, { ...link, action: 'sync' }, { ...link, action: 'unlink' }, {
      ...link,
      action: 'connect',
    }]
  ) {
    assertEquals((await call(body, 'other')).status, 403);
    assertEquals((await call(body, null)).status, 401);
  }
  store.taken = true;
  assertEquals((await call(link)).status, 409);
  store.connection.refreshedAt = new Date(Date.now() - 61 * 60_000).toISOString();
  store.taken = false;
  assertEquals((await call(link)).status, 409);
  assertEquals(store.link, null);
  assertEquals((await call({ action: 'nonsense' })).status, 422);
  assertEquals((await api({}, false).call({ action: 'connect' })).status, 503);
});

Deno.test('github-webhook: syncs linked sites after signed pushes to the main branch only', async () => {
  const { deps, hub, store, sync } = setup({ site: HOME });
  await sync();
  const work: Promise<void>[] = [];
  const handler = createWebhook({
    ...deps,
    secret: 'hook',
    allowedOrigin: '*',
    runInBackground: (w) => work.push(w),
  });
  const send = async (
    options: { ref?: string; secret?: string; repo?: number; event?: string },
  ) => {
    const body = JSON.stringify({
      ref: options.ref ?? 'refs/heads/main',
      repository: { id: options.repo ?? 7, default_branch: 'main' },
      installation: { id: 5 },
    });
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(options.secret ?? 'hook'),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const mac = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)),
    );
    const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
    const res = await handler(
      new Request('http://localhost/github-webhook', {
        method: 'POST',
        headers: {
          'X-Hub-Signature-256': `sha256=${hex}`,
          'X-GitHub-Event': options.event ?? 'push',
        },
        body,
      }),
    );
    return res.status;
  };
  assertEquals(await send({ secret: 'wrong' }), 401);
  assertEquals(await send({ ref: 'refs/heads/draft' }), 202);
  assertEquals(await send({ repo: 99 }), 202);
  assertEquals(await send({ event: 'ping' }), 202);
  assertEquals(work.length, 0);
  hub.push({ ...HOME, 'index.html': 'pushed' });
  assertEquals(await send({}), 202);
  await Promise.all(work);
  assertEquals(store.files!['index.html'], 'pushed');
  const unsigned = await handler(
    new Request('http://localhost/github-webhook', { method: 'POST', body: '{}' }),
  );
  assertEquals(unsigned.status, 401);
});
