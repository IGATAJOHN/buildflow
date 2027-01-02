import { type AuthVerifier, requireUser } from '../_shared/auth.ts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnavailableError,
  ValidationError,
} from '../_shared/errors.ts';
import {
  type GithubAccount,
  type GithubApp,
  GithubError,
  type GithubRepository,
  toBase64Url,
} from '../_shared/github/app.ts';
import type { GithubStore, NewRepository } from '../_shared/github/store.ts';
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
  /** Waits before asking again whether a new repository is ready. */
  pause?: () => Promise<void>;
}

/**
 * POST { action, … } for a signed-in person:
 *  - connect { siteId?, install?, create? } → { url } on GitHub, to sign in or to choose
 *    repositories. `create` asks for a new repository, which finish makes and links to the site.
 *  - finish { code, state } → { siteId, url?, problem? } after GitHub sends them back. `url` is set
 *    if they must install the app first, `problem` if the new repository couldn't be set up.
 *  - link { siteId, repoId }, sync { siteId, prefer? }, unlink { siteId } → {}
 */
export function createHandler(deps: GithubDeps): (req: Request) => Promise<Response> {
  const requireOwnSite = async (siteId: string, userId: string) => {
    const site = await deps.repository.getSite(siteId);
    if (!site) throw new NotFoundError('Site not found.');
    if (site.owner_id !== userId) throw new ForbiddenError('You do not have access to this site.');
  };

  /** Makes the repository, links it and fills it. Returns what went wrong, if anything. */
  const createRepository = async (
    github: GithubApp,
    account: GithubAccount,
    input: {
      ownerId: string;
      login: string;
      repositories: GithubRepository[];
      siteId: string;
      create: NewRepository;
    },
  ): Promise<string | undefined> => {
    const { store } = deps;
    const { name } = input.create;
    await requireOwnSite(input.siteId, input.ownerId);
    if (await store.getLink(input.siteId)) return 'This site is already linked to a repository.';
    const refused =
      'GitHub hasn’t given PageZuri permission to create repositories. On GitHub, open ' +
      'Settings, then Applications, then PageZuri, accept the new permission, and try again.';
    if (!account.canCreate) return refused;

    let repository: GithubRepository;
    try {
      repository = await account.createRepository(input.create);
    } catch (err) {
      if (!(err instanceof GithubError)) throw err;
      deps.logger({
        level: 'error',
        msg: 'github repository not created',
        error: err.message,
        cause: String(err.cause),
      });
      if (err.status === 403) return refused;
      return err.status === 422 && /already exists/i.test(String(err.cause))
        ? `You already have a repository called ${name}. Choose another name.`
        : 'GitHub couldn’t create the repository. Please try again.';
    }
    await store.saveConnection(input.ownerId, input.login, [...input.repositories, repository]);

    // GitHub lets the app use repositories it creates, but that can take a moment.
    const ready = async () => {
      try {
        await github.openRepo({ ...repository, repoId: repository.id });
        return true;
      } catch (err) {
        if (err instanceof GithubError) return false;
        throw err;
      }
    };
    for (let attempt = 1; !await ready(); attempt++) {
      if (attempt === 4) {
        return `We created ${repository.name}, but PageZuri can’t use it yet. Select “Choose ` +
          'repositories on GitHub”, add it there, then link it here.';
      }
      await (deps.pause ?? (() => new Promise<void>((done) => setTimeout(done, 1000))))();
    }
    if (!await store.createLink(input.siteId, repository)) {
      return `We created ${repository.name}, but this site is already linked to a repository.`;
    }
    await syncSite({ ...deps, github }, input.siteId);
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
          else if (input.create) throw new ValidationError('Choose a site for the repository.');
          const state = randomToken();
          const verifier = randomToken();
          const create = input.create && { ...input.create, requestedAt: new Date().toISOString() };
          await store.startAuth({
            ownerId: user.id,
            state,
            verifier,
            siteId: input.siteId,
            create,
          });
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
          let signedIn: Awaited<ReturnType<GithubApp['identify']>>;
          try {
            signedIn = await github.identify({
              code: input.code,
              verifier: started.verifier,
              redirectUrl,
            });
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
          const { login, repositories, account } = signedIn;
          await store.saveConnection(user.id, login, repositories);
          const { siteId, create } = started;
          // An old request must not make a repository nobody expects any more.
          if (!siteId || !create || Date.now() - Date.parse(create.requestedAt) > SIGN_IN_MS) {
            return jsonResponse({ siteId });
          }
          if (!account) {
            // Coming back from installing the app starts a new sign-in, which carries on from here.
            await store.startAuth({
              ownerId: user.id,
              state: randomToken(),
              verifier: randomToken(),
              siteId,
              create: { ...create, requestedAt: new Date().toISOString() },
            });
            return jsonResponse({ siteId, url: github.installUrl() });
          }
          const problem = await createRepository(github, account, {
            ownerId: user.id,
            login,
            repositories,
            siteId,
            create,
          });
          return jsonResponse({ siteId, problem });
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
