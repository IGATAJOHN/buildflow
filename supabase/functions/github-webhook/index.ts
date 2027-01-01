import { getGithubDeps, runInBackground } from '../_shared/github/deps.ts';
import { createHandler } from './handler.ts';

Deno.serve(createHandler({
  ...getGithubDeps(),
  secret: Deno.env.get('GITHUB_WEBHOOK_SECRET')?.trim() || null,
  runInBackground,
}));
