import { assertEquals, assertInstanceOf, assertRejects, assertThrows } from '@std/assert';
import { ValidationError } from './errors.ts';
import { isValidSlug, parseJsonBody, parseWith, publishRequestSchema } from './validation.ts';

const SITE_ID = '33333333-3333-4333-8333-333333333333';

Deno.test('isValidSlug', () => {
  for (const ok of ['abc', 'my-shop', 'a1-b2-c3', 'x'.repeat(63)]) {
    assertEquals(isValidSlug(ok), true, ok);
  }
  for (
    const bad of [
      null,
      undefined,
      '',
      'ab',
      'ABC',
      'a_b',
      'a--b',
      '-ab',
      'ab-',
      'a b',
      'x'.repeat(64),
    ]
  ) {
    assertEquals(isValidSlug(bad), false, String(bad));
  }
});

Deno.test('publishRequestSchema accepts a valid body', () => {
  assertEquals(parseWith(publishRequestSchema, { siteId: SITE_ID, publish: false }), {
    siteId: SITE_ID,
    publish: false,
  });
});

Deno.test('parseWith throws ValidationError listing issue paths', () => {
  const err = assertThrows(
    () => parseWith(publishRequestSchema, { siteId: 'nope' }),
    ValidationError,
  );
  assertEquals(err.status, 422);
  const paths = (err.details as { issues: { path: string }[] }).issues.map((i) => i.path).sort();
  assertEquals(paths, ['publish', 'siteId']);
});

Deno.test('parseJsonBody rejects malformed JSON with 422', async () => {
  const req = new Request('http://localhost', { method: 'POST', body: '{' });
  const err = await assertRejects(() => parseJsonBody(req, publishRequestSchema));
  assertInstanceOf(err, ValidationError);
  assertEquals(err.code, 'VALIDATION_FAILED');
});
