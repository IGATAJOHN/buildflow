import { positiveInt } from '../_shared/config.ts';
import { getAppDeps } from '../_shared/deps.ts';
import { createAnthropicModel } from './anthropic.ts';
import { createHandler } from './handler.ts';

const { config, repository, auth, logger } = getAppDeps();
const apiKey = Deno.env.get('ANTHROPIC_API_KEY')?.trim();
const edge = (globalThis as { EdgeRuntime?: { waitUntil(work: Promise<unknown>): void } })
  .EdgeRuntime;

Deno.serve(createHandler({
  repository,
  auth,
  logger,
  allowedOrigin: config.allowedOrigin,
  model: apiKey ? createAnthropicModel(apiKey) : null,
  // Supabase stops functions after 150s on the Free plan and 400s on paid plans.
  deadlineMs: positiveInt(Deno.env.get('GENERATION_DEADLINE_SECONDS'), 125) * 1000,
  ownerDailyLimit: positiveInt(Deno.env.get('DAILY_MESSAGES_PER_USER'), 10),
  platformDailyLimit: positiveInt(Deno.env.get('DAILY_MESSAGES_TOTAL'), 100),
  runInBackground: (work) => edge?.waitUntil(work),
}));
