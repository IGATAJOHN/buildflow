import { assertEquals } from '@std/assert';
import { stub } from '@std/testing/mock';
import { captureLogs, InMemorySiteRepository } from '../_shared/test_utils.ts';
import type { HealthResponse } from '../_shared/types.ts';
import { createHandler, overallStatus } from './handler.ts';

const req = (method = 'GET') => new Request('http://localhost/functions/v1/health', { method });

function setup(times: number[] = [0, 5], extra: { timeoutMs?: number } = {}) {
  const repository = new InMemorySiteRepository();
  let i = 0;
  // Latency clock: first call = ping start, second = ping end.
  const now = () => times[Math.min(i++, times.length - 1)];
  const handler = createHandler({
    repository,
    allowedOrigin: '*',
    logger: captureLogs().logger,
    now,
    clock: () => new Date('2026-12-17T00:00:00.000Z'),
    degradedThresholdMs: 1000,
    ...extra,
  });
  return { handler, repository };
}

Deno.test('health: healthy → 200', async () => {
  const { handler } = setup([0, 5]);
  const res = await handler(req());
  assertEquals(res.status, 200);
  const body = await res.json() as HealthResponse;
  assertEquals(body.status, 'healthy');
  assertEquals(body.services.database, { status: 'up', latencyMs: 5 });
  assertEquals(body.timestamp, '2026-12-17T00:00:00.000Z');
});

Deno.test('health: slow database → degraded, 200', async () => {
  const { handler } = setup([0, 1500]);
  const res = await handler(req());
  assertEquals(res.status, 200);
  const body = await res.json() as HealthResponse;
  assertEquals(body.status, 'degraded');
  assertEquals(body.services.database.latencyMs, 1500);
});

Deno.test('health: database failure → unhealthy, 503, no internal details', async () => {
  const { handler, repository } = setup();
  using _ping = stub(repository, 'ping', () => Promise.reject(new Error('password=hunter2')));
  const res = await handler(req());
  assertEquals(res.status, 503);
  const body = await res.json() as HealthResponse;
  assertEquals(body.status, 'unhealthy');
  assertEquals(body.services.database.status, 'down');
  assertEquals(body.services.database.error, 'Database unreachable.');
});

Deno.test('health: ping timeout → unhealthy', async () => {
  const { handler, repository } = setup([0], { timeoutMs: 10 });
  let release: () => void = () => {};
  using _ping = stub(
    repository,
    'ping',
    () => new Promise<void>((resolve) => (release = resolve)),
  );
  const res = await handler(req());
  release();
  assertEquals(res.status, 503);
  const body = await res.json() as HealthResponse;
  assertEquals(body.services.database.error, 'Timed out after 10ms');
});

Deno.test('health: overallStatus mapping', () => {
  assertEquals(overallStatus({ status: 'up', latencyMs: 10 }, 1000), 'healthy');
  assertEquals(overallStatus({ status: 'up', latencyMs: 1000 }, 1000), 'healthy');
  assertEquals(overallStatus({ status: 'up', latencyMs: 1001 }, 1000), 'degraded');
  assertEquals(overallStatus({ status: 'down', latencyMs: 0 }, 1000), 'unhealthy');
});

Deno.test('health: 405 for POST', async () => {
  const { handler } = setup();
  const res = await handler(req('POST'));
  assertEquals(res.status, 405);
  await res.body?.cancel();
});
