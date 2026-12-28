import { assertEquals } from '@std/assert';
import { assertSpyCallArgs, assertSpyCalls, spy } from '@std/testing/mock';
import { NotFoundError, ValidationError } from './errors.ts';
import { corsHeaders, jsonResponse, withHttp } from './http.ts';

const req = (method = 'GET') => new Request('http://localhost/functions/v1/x?y=1', { method });

Deno.test('corsHeaders: wildcard vs specific origin', () => {
  assertEquals(corsHeaders('*', ['GET'])['Vary'], undefined);
  assertEquals(corsHeaders('https://a.example', ['GET'])['Vary'], 'Origin');
  assertEquals(
    corsHeaders('*', ['GET', 'POST'])['Access-Control-Allow-Methods'],
    'GET, POST, OPTIONS',
  );
});

Deno.test('jsonResponse: sets JSON content type', async () => {
  const res = jsonResponse({ ok: true }, 201);
  assertEquals(res.status, 201);
  assertEquals(res.headers.get('Content-Type'), 'application/json; charset=utf-8');
  assertEquals(await res.json(), { ok: true });
});

Deno.test('withHttp: logs method, path, status, durationMs', async () => {
  const logger = spy((_entry: Record<string, unknown>) => {});
  const times = [10, 12.5];
  const handler = withHttp(
    { methods: ['GET'], allowedOrigin: '*', logger, now: () => times.shift()! },
    () => jsonResponse({ ok: true }),
  );
  const res = await handler(req());
  await res.body?.cancel();
  assertSpyCalls(logger, 1);
  assertSpyCallArgs(logger, 0, [{
    level: 'info',
    msg: 'request',
    method: 'GET',
    path: '/functions/v1/x',
    status: 200,
    durationMs: 2.5,
  }]);
});

Deno.test('withHttp: maps AppErrors to the error envelope', async () => {
  const handler = withHttp({ methods: ['GET'], allowedOrigin: '*', logger: () => {} }, () => {
    throw new ValidationError('Bad.', { field: 'x' });
  });
  const res = await handler(req());
  assertEquals(res.status, 422);
  assertEquals(res.headers.get('Access-Control-Allow-Origin'), '*');
  assertEquals(await res.json(), {
    error: { code: 'VALIDATION_FAILED', message: 'Bad.', details: { field: 'x' } },
  });
});

Deno.test('withHttp: omits details when absent', async () => {
  const handler = withHttp({ methods: ['GET'], allowedOrigin: '*', logger: () => {} }, () => {
    throw new NotFoundError();
  });
  const res = await handler(req());
  assertEquals(await res.json(), { error: { code: 'NOT_FOUND', message: 'Resource not found.' } });
});

Deno.test('withHttp: unknown errors become a generic 500 and are logged', async () => {
  const entries: Record<string, unknown>[] = [];
  const handler = withHttp(
    { methods: ['GET'], allowedOrigin: '*', logger: (e) => entries.push(e) },
    () => Promise.reject(new TypeError('boom', { cause: { message: 'pg detail' } })),
  );
  const res = await handler(req());
  assertEquals(res.status, 500);
  assertEquals(await res.json(), {
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
  });
  assertEquals(entries[0].level, 'error');
  assertEquals(entries[0].error, {
    name: 'TypeError',
    message: 'boom',
    cause: { message: 'pg detail' },
  });
});

Deno.test('withHttp: 405 with Allow header and OPTIONS 204 never call the route', async () => {
  const route = spy(() => jsonResponse({}));
  const handler = withHttp({ methods: ['POST'], allowedOrigin: '*', logger: () => {} }, route);
  const notAllowed = await handler(req('DELETE'));
  assertEquals(notAllowed.status, 405);
  assertEquals(notAllowed.headers.get('Allow'), 'POST, OPTIONS');
  assertEquals((await notAllowed.json()).error.code, 'METHOD_NOT_ALLOWED');
  const preflight = await handler(req('OPTIONS'));
  assertEquals(preflight.status, 204);
  assertEquals(preflight.headers.get('Access-Control-Allow-Origin'), '*');
  assertSpyCalls(route, 0);
});
