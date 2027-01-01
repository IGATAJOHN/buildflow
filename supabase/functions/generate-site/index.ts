import { positiveInt } from '../_shared/config.ts';
import { getAppDeps } from '../_shared/deps.ts';
import { getGithubDeps, runInBackground } from '../_shared/github/deps.ts';
import { syncSite } from '../_shared/github/sync.ts';
import { createAnthropicModel } from './anthropic.ts';
import { createHandler } from './handler.ts';

const { config, repository, auth, logger } = getAppDeps();
const apiKey = Deno.env.get('ANTHROPIC_API_KEY')?.trim();
const githubDeps = getGithubDeps();

Deno.serve(createHandler({
  repository,
  auth,
  logger,
  allowedOrigin: config.allowedOrigin,
  model: apiKey ? createAnthropicModel(apiKey) : null,
  // Supabase stops functions after 150s on the Free plan and 400s on paid plans.
  deadlineMs: positiveInt(Deno.env.get('GENERATION_DEADLINE_SECONDS'), 125) * 1000,
  runInBackground,
  afterwards: (siteId) => syncSite(githubDeps, siteId),
}));
