import { type AuthVerifier, requireUser } from '../_shared/auth.ts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnavailableError,
  ValidationError,
} from '../_shared/errors.ts';
import { type GithubApp, GithubError, toBase64Url } from '../_shared/github/app.ts';
import type { GithubStore } from '../_shared/github/store.ts';
import { syncSite } from '../_shared/github/sync.ts';
import { jsonResponse, type Logger, withHttp } from '../_shared/http.ts';
import type { SiteRepository } from '../_shared/repository.ts';
import { githubRequestSchema, parseJsonBody } from '../_shared/validation.ts';

const SIGN_IN_MS = 15 * 60_000;
/** Access on GitHub can be taken away, so the list is only trusted for a while. */
const LIST_MS = 60 * 60_000;

export interface GithubDeps {
  auth: AuthVerifier;
  repository: Pick<SiteRepository, 'getSite'>;
  store: GithubStore;
  github: GithubApp | null;
  /** Where the web app runs, without a trailing slash. GitHub sends people back there. */
  appUrl: string;
  allowedOrigin: string;
  logger: Logger;
}

/**
 * POST { action, … } for a signed-in person:
 *  - connect { siteId?, install? } → { url } on GitHub, to sign in or to choose repositories
 *  - finish { code, state } → { siteId } after GitHub sends them back
 *  - link { siteId, repoId }, sync { siteId, prefer? }, unlink { siteId } → {}
 */
export function createHandler(deps: GithubDeps): (req: Request) => Promise<Response> {
  const requireOwnSite = async (siteId: string, userId: string) => {
    const site = await deps.repository.getSite(siteId);
    if (!site) throw new NotFoundError('Site not found.');
    if (site.owner_id !== userId) throw new ForbiddenError('You do not have access to this site.');
  };

  return withHttp(
    { methods: ['POST'], allowedOrigin: deps.allowedOrigin, logger: deps.logger },
    async (req) => {
      const user = await requireUser(req, deps.auth);
      const input = await parseJsonBody(req, githubRequestSchema);
      const { github, store } = deps;
      if (!github) throw new UnavailableError('GitHub isn’t set up yet.');
      const redirectUrl = `${deps.appUrl}/github`;

      switch (input.action) {
        case 'connect': {
          if (input.siteId) await requireOwnSite(input.siteId, user.id);
          const state = randomToken();
          const verifier = randomToken();
          await store.startAuth({ ownerId: user.id, state, verifier, siteId: input.siteId });
          if (input.install) return jsonResponse({ url: github.installUrl() });
          const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
          const challenge = toBase64Url(new Uint8Array(digest));
          return jsonResponse({ url: github.authorizeUrl({ state, challenge, redirectUrl }) });
        }

        case 'finish': {
          const started = await store.takeAuth(user.id);
          // The state proves that this person started this sign-in, not someone who sent them a link.
          if (
            !started || started.state !== input.state ||
            Date.now() - Date.parse(started.startedAt) > SIGN_IN_MS
          ) throw new ValidationError('This GitHub sign-in has expired. Please try again.');
          try {
            const { login, repositories } = await github.identify({
              code: input.code,
              verifier: started.verifier,
              redirectUrl,
            });
            await store.saveConnection(user.id, login, repositories);
          } catch (err) {
            if (!(err instanceof GithubError)) throw err;
            deps.logger({
              level: 'error',
              msg: 'github sign-in failed',
              error: err.message,
              cause: String(err.cause),
            });
            throw new ValidationError('GitHub didn’t complete the sign-in. Please try again.');
          }
          return jsonResponse({ siteId: started.siteId });
        }

        case 'link': {
          await requireOwnSite(input.siteId, user.id);
          const connection = await store.getConnection(user.id);
          const fresh = connection?.refreshedAt &&
            Date.now() - Date.parse(connection.refreshedAt) < LIST_MS;
          if (!connection || !fresh) {
            throw new ConflictError('Refresh your repository list first.');
          }
          const repository = connection.repositories.find((repo) => repo.id === input.repoId);
          if (!repository) throw new NotFoundError('You can’t use this repository.');
          if (!await store.createLink(input.siteId, repository)) {
            throw new ConflictError('This repository is already linked to a site.');
          }
          await syncSite(deps, input.siteId);
          return jsonResponse({});
        }

        case 'sync':
          await requireOwnSite(input.siteId, user.id);
          await syncSite(deps, input.siteId, input.prefer);
          return jsonResponse({});

        case 'unlink':
          await requireOwnSite(input.siteId, user.id);
          await store.deleteLink(input.siteId);
          return jsonResponse({});
      }
    },
  );
}

function randomToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}
