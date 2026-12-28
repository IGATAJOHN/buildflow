import { jsonResponse, type Logger, withHttp } from '../_shared/http.ts';
import type { SiteRepository } from '../_shared/repository.ts';
import type { HealthResponse, HealthStatus, ServiceHealth } from '../_shared/types.ts';

export interface HealthDeps {
  repository: Pick<SiteRepository, 'ping'>;
  allowedOrigin: string;
  logger?: Logger;
  /** Monotonic clock (ms) used to measure latency. */
  now?: () => number;
  /** Wall clock for the response timestamp. */
  clock?: () => Date;
  /** Latency above which the database is reported as degraded. Default 1000ms. */
  degradedThresholdMs?: number;
  /** Ping timeout after which the database is reported as down. Default 3000ms. */
  timeoutMs?: number;
}

export function overallStatus(database: ServiceHealth, degradedThresholdMs: number): HealthStatus {
  if (database.status === 'down') return 'unhealthy';
  return database.latencyMs > degradedThresholdMs ? 'degraded' : 'healthy';
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** GET — reports dependency health. healthy/degraded → 200, unhealthy → 503. */
export function createHandler(deps: HealthDeps): (req: Request) => Promise<Response> {
  const now = deps.now ?? (() => performance.now());
  const clock = deps.clock ?? (() => new Date());
  const degradedThresholdMs = deps.degradedThresholdMs ?? 1000;
  const timeoutMs = deps.timeoutMs ?? 3000;

  return withHttp(
    { methods: ['GET'], allowedOrigin: deps.allowedOrigin, logger: deps.logger },
    async () => {
      const started = now();
      let database: ServiceHealth;
      try {
        await withTimeout(deps.repository.ping(), timeoutMs);
        database = { status: 'up', latencyMs: Math.round(now() - started) };
      } catch (err) {
        database = {
          status: 'down',
          latencyMs: Math.round(now() - started),
          error: err instanceof Error && err.message.startsWith('Timed out')
            ? err.message
            : 'Database unreachable.',
        };
      }

      const status = overallStatus(database, degradedThresholdMs);
      const body: HealthResponse = {
        status,
        timestamp: clock().toISOString(),
        services: { database },
      };
      return jsonResponse(body, status === 'unhealthy' ? 503 : 200, {
        'Cache-Control': 'no-store',
      });
    },
  );
}
