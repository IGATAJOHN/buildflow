import { getGithubDeps } from '../_shared/github/deps.ts';
import { createHandler } from './handler.ts';

Deno.serve(createHandler({
  ...getGithubDeps(),
  appUrl: (Deno.env.get('APP_URL')?.trim() || 'http://localhost:5173').replace(/\/+$/, ''),
}));
