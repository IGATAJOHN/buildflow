import { assertEquals, assertExists, assertFalse } from '@std/assert';
import { assertSpyCalls, spy } from '@std/testing/mock';
import {
  captureLogs,
  FakeAuthVerifier,
  InMemorySiteRepository,
  makePage,
  makePublishablePages,
  makeSection,
  makeSite,
  OTHER_USER_ID,
  OWNER_ID,
  readJson,
  SITE_ID,
} from '../_shared/test_utils.ts';
import type { PublishCheck, PublishSiteResponse, SiteSnapshot } from '../_shared/types.ts';
import { createHandler } from './handler.ts';

const URL_BASE = 'http://localhost/functions/v1/publish-site';
const NOW = new Date('2026-12-17T12:00:00.000Z');

function setup(
  options: { pages?: ReturnType<typeof makePublishablePages>; site?: ReturnType<typeof makeSite> } =
    {},
) {
  const repository = new InMemorySiteRepository(
    [options.site ?? makeSite()],
    { [SITE_ID]: options.pages ?? makePublishablePages() },
  );
  const auth = new FakeAuthVerifier({
    'owner-token': { id: OWNER_ID },
    'other-token': { id: OTHER_USER_ID },
  });
  const logs = captureLogs();
  const handler = createHandler({
    repository,
    auth,
    allowedOrigin: '*',
    logger: logs.logger,
    clock: () => NOW,
  });
  return { repository, auth, logs, handler };
}

function post(body: unknown, token: string | null = 'owner-token', method = 'POST'): Request {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return new Request(URL_BASE, {
    method,
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

interface ErrorJson {
  error: { code: string; message: string; details?: unknown };
}

Deno.test('publish-site: publishes a ready site and stores the snapshot', async () => {
  const { handler, repository, logs } = setup();
  const setPublished = spy(repository, 'setPublished');

  const res = await handler(post({ siteId: SITE_ID, publish: true }));

  assertEquals(res.status, 200);
  assertEquals(res.headers.get('Access-Control-Allow-Origin'), '*');
  assertEquals(await readJson<PublishSiteResponse>(res), {
    siteId: SITE_ID,
    slug: 'northline-cycle-repair',
    status: 'published',
    publishedAt: NOW.toISOString(),
  });
  assertSpyCalls(setPublished, 1);

  const stored = repository.sites.get(SITE_ID)!;
  assertEquals(stored.status, 'published');
  const snapshot = stored.published_snapshot as SiteSnapshot;
  assertEquals(snapshot.pages.map((p) => p.path), ['home', 'services']);
  assertEquals(snapshot.pages[0].sections.map((s) => s.heading), [
    'Fast, friendly repairs',
    'Visit us',
  ]);
  assertEquals(logs.entries[0].status, 200);
  assertEquals(logs.entries[0].method, 'POST');
  assertEquals(logs.entries[0].path, '/functions/v1/publish-site');
  assertEquals(typeof logs.entries[0].durationMs, 'number');
});

Deno.test('publish-site: unpublishes and clears the snapshot', async () => {
  const { handler, repository } = setup({
    site: makeSite({
      status: 'published',
      published_at: '2026-12-01T00:00:00.000Z',
      published_snapshot: { name: 'x', theme: { preset: 'slate', accent: 'sky' }, pages: [] },
    }),
  });
  const getPages = spy(repository, 'getPagesWithSections');

  const res = await handler(post({ siteId: SITE_ID, publish: false }));

  assertEquals(res.status, 200);
  assertEquals(await readJson<PublishSiteResponse>(res), {
    siteId: SITE_ID,
    slug: 'northline-cycle-repair',
    status: 'draft',
    publishedAt: null,
  });
  const stored = repository.sites.get(SITE_ID)!;
  assertEquals(stored.published_snapshot, null);
  assertEquals(stored.published_at, null);
  assertSpyCalls(getPages, 0);
});

Deno.test('publish-site: 401 when the Authorization header is missing', async () => {
  const { handler, auth } = setup();
  const verify = spy(auth, 'verify');
  const res = await handler(post({ siteId: SITE_ID, publish: true }, null));
  assertEquals(res.status, 401);
  assertEquals((await readJson<ErrorJson>(res)).error.code, 'UNAUTHORIZED');
  assertSpyCalls(verify, 0);
});

Deno.test('publish-site: 401 when the Authorization header is not a bearer token', async () => {
  const { handler } = setup();
  const req = new Request(URL_BASE, {
    method: 'POST',
    headers: { Authorization: 'Basic abc' },
    body: JSON.stringify({ siteId: SITE_ID, publish: true }),
  });
  const res = await handler(req);
  assertEquals(res.status, 401);
  await res.body?.cancel();
});

Deno.test('publish-site: 401 when the token is invalid', async () => {
  const { handler } = setup();
  const res = await handler(post({ siteId: SITE_ID, publish: true }, 'bogus-token'));
  assertEquals(res.status, 401);
  const body = await readJson<ErrorJson>(res);
  assertEquals(body.error.code, 'UNAUTHORIZED');
  assertEquals(body.error.message, 'Invalid or expired token.');
});

Deno.test('publish-site: 403 when the caller does not own the site', async () => {
  const { handler, repository } = setup();
  const setPublished = spy(repository, 'setPublished');
  const res = await handler(post({ siteId: SITE_ID, publish: true }, 'other-token'));
  assertEquals(res.status, 403);
  assertEquals((await readJson<ErrorJson>(res)).error.code, 'FORBIDDEN');
  assertSpyCalls(setPublished, 0);
  assertEquals(repository.sites.get(SITE_ID)!.status, 'draft');
});

Deno.test('publish-site: 404 when the site does not exist', async () => {
  const { handler } = setup();
  const res = await handler(
    post({ siteId: '99999999-9999-4999-8999-999999999999', publish: true }),
  );
  assertEquals(res.status, 404);
  assertEquals((await readJson<ErrorJson>(res)).error.code, 'NOT_FOUND');
});

Deno.test('publish-site: 422 with check details when the site is not ready', async () => {
  const { handler, repository } = setup({
    site: makeSite({ name: '  ' }),
    pages: [makePage({ sections: [makeSection({ heading: 'Hidden', visible: false })] })],
  });
  const setPublished = spy(repository, 'setPublished');

  const res = await handler(post({ siteId: SITE_ID, publish: true }));

  assertEquals(res.status, 422);
  const body = await readJson<ErrorJson>(res);
  assertEquals(body.error.code, 'VALIDATION_FAILED');
  const checks = (body.error.details as { checks: PublishCheck[] }).checks;
  assertEquals(
    checks.map((c) => [c.id, c.passed]),
    [['site-name', false], ['home-page', true], ['home-content', false], ['slug-format', true]],
  );
  for (const check of checks) {
    assertExists(check.label);
    assertExists(check.message);
  }
  assertSpyCalls(setPublished, 0);
  assertEquals(repository.sites.get(SITE_ID)!.status, 'draft');
});

Deno.test('publish-site: 422 when the site has no home page', async () => {
  const { handler } = setup({ pages: [] });
  const res = await handler(post({ siteId: SITE_ID, publish: true }));
  assertEquals(res.status, 422);
  const checks = ((await readJson<ErrorJson>(res)).error.details as { checks: PublishCheck[] })
    .checks;
  assertFalse(checks.find((c) => c.id === 'home-page')!.passed);
});

Deno.test('publish-site: 422 VALIDATION_FAILED for invalid bodies', async (t) => {
  const cases: [string, unknown][] = [
    ['malformed JSON', '{not json'],
    ['missing fields', {}],
    ['non-uuid siteId', { siteId: 'abc', publish: true }],
    ['non-boolean publish', { siteId: SITE_ID, publish: 'yes' }],
  ];
  for (const [name, body] of cases) {
    await t.step(name, async () => {
      const { handler } = setup();
      const res = await handler(post(body));
      assertEquals(res.status, 422);
      const json = await readJson<ErrorJson>(res);
      assertEquals(json.error.code, 'VALIDATION_FAILED');
      assertExists((json.error.details as { issues: unknown[] }).issues);
    });
  }
});

Deno.test('publish-site: 405 for non-POST methods', async () => {
  const { handler } = setup();
  const res = await handler(new Request(URL_BASE, { method: 'GET' }));
  assertEquals(res.status, 405);
  assertEquals(res.headers.get('Allow'), 'POST, OPTIONS');
  assertEquals((await readJson<ErrorJson>(res)).error.code, 'METHOD_NOT_ALLOWED');
});

Deno.test('publish-site: OPTIONS preflight returns CORS headers', async () => {
  const { handler, auth } = setup();
  const verify = spy(auth, 'verify');
  const res = await handler(new Request(URL_BASE, { method: 'OPTIONS' }));
  assertEquals(res.status, 204);
  assertEquals(res.headers.get('Access-Control-Allow-Origin'), '*');
  assertEquals(res.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
  assertExists(res.headers.get('Access-Control-Allow-Headers')?.includes('authorization'));
  assertSpyCalls(verify, 0);
});

Deno.test('publish-site: 500 INTERNAL_ERROR without leaking repository errors', async () => {
  const { handler, repository, logs } = setup();
  repository.failWith = new Error('connection refused: secret-host');
  const res = await handler(post({ siteId: SITE_ID, publish: true }));
  assertEquals(res.status, 500);
  const text = await res.text();
  assertEquals(JSON.parse(text).error.code, 'INTERNAL_ERROR');
  assertFalse(text.includes('secret-host'));
  assertEquals(logs.entries[0].level, 'error');
});

Deno.test('publish-site: publishes the current AI-built version instead of sections', async () => {
  const { handler, repository } = setup({
    site: makeSite({ current_version_id: 'v2' }),
    pages: [],
  });
  repository.versions.set('v2', { 'index.html': '<h1>Hi</h1>' });
  const res = await handler(post({ siteId: SITE_ID, publish: true }));
  assertEquals(res.status, 200);
  await res.body?.cancel();
  const snapshot = repository.sites.get(SITE_ID)!.published_snapshot as SiteSnapshot;
  assertEquals(snapshot.files, { 'index.html': '<h1>Hi</h1>' });
  assertEquals(snapshot.pages, []);
});

Deno.test('publish-site: 422 when an AI-built version has no home page', async () => {
  const { handler, repository } = setup({ site: makeSite({ current_version_id: 'v2' }) });
  repository.versions.set('v2', { 'about.html': 'x' });
  const res = await handler(post({ siteId: SITE_ID, publish: true }));
  assertEquals(res.status, 422);
  await res.body?.cancel();
});
