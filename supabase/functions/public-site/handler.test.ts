import { assertEquals, assertFalse } from '@std/assert';
import { assertSpyCalls, spy } from '@std/testing/mock';
import { buildSnapshot } from '../_shared/publishing.ts';
import {
  captureLogs,
  InMemorySiteRepository,
  makePublishablePages,
  makeSite,
  readJson,
} from '../_shared/test_utils.ts';
import type { PublicSiteResponse } from '../_shared/types.ts';
import { createHandler } from './handler.ts';

const BASE = 'http://localhost/functions/v1/public-site';
const PUBLISHED_AT = '2026-12-10T09:30:00.000Z';

function setup() {
  const publishedSite = makeSite({
    status: 'published',
    published_at: PUBLISHED_AT,
    published_snapshot: buildSnapshot(makeSite(), makePublishablePages()),
    description: 'draft-only description',
  });
  const draftSite = makeSite({
    id: '66666666-6666-4666-8666-666666666666',
    slug: 'draft-site',
    name: 'Secret draft',
  });
  const repository = new InMemorySiteRepository([publishedSite, draftSite]);
  const logs = captureLogs();
  const handler = createHandler({
    repository,
    allowedOrigin: 'https://app.example',
    logger: logs.logger,
  });
  return { handler, repository, logs };
}

const get = (query: string, method = 'GET') => new Request(`${BASE}${query}`, { method });

Deno.test('public-site: 200 returns only the published snapshot', async () => {
  const { handler } = setup();
  const res = await handler(get('?slug=northline-cycle-repair'));
  assertEquals(res.status, 200);
  // Cached by the CDN for a minute, never by browsers.
  assertEquals(
    res.headers.get('Cache-Control'),
    'public, max-age=0, s-maxage=60, must-revalidate',
  );
  assertEquals(res.headers.get('Access-Control-Allow-Origin'), 'https://app.example');
  assertEquals(res.headers.get('Vary'), 'Origin');

  const text = await res.text();
  const body = JSON.parse(text) as PublicSiteResponse;
  assertEquals(Object.keys(body).sort(), ['name', 'pages', 'publishedAt', 'theme']);
  assertEquals(body.name, 'Northline Cycle Repair');
  assertEquals(body.publishedAt, PUBLISHED_AT);
  assertEquals(body.theme, { preset: 'evergreen', accent: 'citrus' });
  assertEquals(body.pages.map((p) => p.path), ['home', 'services']);
  assertFalse(text.includes('owner_id'));
  assertFalse(text.includes('11111111-1111-4111-8111-111111111111'));
  assertFalse(text.includes('draft-only description'));
  assertFalse(text.includes('Hidden'));
});

Deno.test('public-site: 404 for a draft (unpublished) site', async () => {
  const { handler } = setup();
  const res = await handler(get('?slug=draft-site'));
  assertEquals(res.status, 404);
  const text = await res.text();
  assertEquals(JSON.parse(text).error.code, 'NOT_FOUND');
  assertFalse(text.includes('Secret draft'));
});

Deno.test('public-site: 404 for an unknown slug', async () => {
  const { handler } = setup();
  const res = await handler(get('?slug=nobody-here'));
  assertEquals(res.status, 404);
  await res.body?.cancel();
});

Deno.test('public-site: 404 without hitting the repository for missing/invalid slugs', async (t) => {
  for (
    const query of [
      '',
      '?slug=',
      '?slug=ab',
      '?slug=Bad_Slug',
      '?slug=a--b',
      `?slug=${'a'.repeat(64)}`,
    ]
  ) {
    await t.step(query || '(no query)', async () => {
      const { handler, repository } = setup();
      const lookup = spy(repository, 'getPublishedBySlug');
      const res = await handler(get(query));
      assertEquals(res.status, 404);
      assertEquals((await readJson<{ error: { code: string } }>(res)).error.code, 'NOT_FOUND');
      assertSpyCalls(lookup, 0);
    });
  }
});

Deno.test('public-site: 500 when the repository fails', async () => {
  const { handler, repository, logs } = setup();
  repository.failWith = new Error('db down');
  const res = await handler(get('?slug=northline-cycle-repair'));
  assertEquals(res.status, 500);
  const text = await res.text();
  assertEquals(JSON.parse(text).error.code, 'INTERNAL_ERROR');
  assertFalse(text.includes('db down'));
  assertEquals(logs.entries[0].level, 'error');
  assertEquals((logs.entries[0].error as { message: string }).message, 'db down');
});

Deno.test('public-site: 405 for POST and 204 for OPTIONS', async () => {
  const { handler } = setup();
  const res = await handler(get('?slug=northline-cycle-repair', 'POST'));
  assertEquals(res.status, 405);
  await res.body?.cancel();
  const preflight = await handler(get('', 'OPTIONS'));
  assertEquals(preflight.status, 204);
  assertEquals(preflight.headers.get('Access-Control-Allow-Methods'), 'GET, OPTIONS');
});
