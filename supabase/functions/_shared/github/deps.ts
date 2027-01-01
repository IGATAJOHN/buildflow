import { getAppDeps } from '../deps.ts';
import { createGithubApp } from './app.ts';

/** Dependencies of the GitHub functions. `github` is null until the GitHub App is configured. */
export function getGithubDeps() {
  const { config, auth, logger, repository, githubStore } = getAppDeps();
  const read = (name: string) => Deno.env.get(name)?.trim() || undefined;
  const clientId = read('GITHUB_APP_CLIENT_ID');
  const clientSecret = read('GITHUB_APP_CLIENT_SECRET');
  const slug = read('GITHUB_APP_SLUG');
  const privateKey = read('GITHUB_APP_PRIVATE_KEY');
  return {
    auth,
    logger,
    repository,
    store: githubStore,
    allowedOrigin: config.allowedOrigin,
    github: clientId && clientSecret && slug && privateKey
      ? createGithubApp({ clientId, clientSecret, slug, privateKey })
      : null,
  };
}

/** Keeps work alive after the response has been sent. */
export function runInBackground(work: Promise<unknown>): void {
  (globalThis as { EdgeRuntime?: { waitUntil(work: Promise<unknown>): void } })
    .EdgeRuntime?.waitUntil(work);
}
