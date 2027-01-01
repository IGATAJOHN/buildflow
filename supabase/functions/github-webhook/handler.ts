import { UnauthorizedError, UnavailableError, ValidationError } from '../_shared/errors.ts';
import type { GithubStore } from '../_shared/github/store.ts';
import { type SyncDeps, syncSite } from '../_shared/github/sync.ts';
import { jsonResponse, type Logger, withHttp } from '../_shared/http.ts';
import { githubPushSchema, parseWith } from '../_shared/validation.ts';

export interface GithubWebhookDeps extends SyncDeps {
  store: GithubStore;
  /** Shared with GitHub to sign its requests. Null until configured. */
  secret: string | null;
  allowedOrigin: string;
  logger: Logger;
  runInBackground: (work: Promise<void>) => void;
}

/** GitHub calls this after every push. It answers at once and syncs the linked site afterwards. */
export function createHandler(deps: GithubWebhookDeps): (req: Request) => Promise<Response> {
  return withHttp(
    { methods: ['POST'], allowedOrigin: deps.allowedOrigin, logger: deps.logger },
    async (req) => {
      if (!deps.secret) throw new UnavailableError('GitHub isn’t set up yet.');
      const body = new Uint8Array(await req.arrayBuffer());
      if (!await isSigned(body, req.headers.get('X-Hub-Signature-256'), deps.secret)) {
        throw new UnauthorizedError('Invalid signature.');
      }
      if (req.headers.get('X-GitHub-Event') === 'push') {
        const { ref, repository, installation } = parsePush(body);
        if (installation && ref === `refs/heads/${repository.default_branch}`) {
          const siteId = await deps.store.findSiteByRepo(repository.id, installation.id);
          if (siteId) deps.runInBackground(syncSite(deps, siteId));
        }
      }
      return jsonResponse({ received: true }, 202);
    },
  );
}

function parsePush(body: Uint8Array) {
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new ValidationError('Request body must be valid JSON.');
  }
  return parseWith(githubPushSchema, raw);
}

async function isSigned(
  body: Uint8Array<ArrayBuffer>,
  header: string | null,
  secret: string,
): Promise<boolean> {
  const hex = /^sha256=([0-9a-f]{64})$/.exec(header ?? '')?.[1];
  if (!hex) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const signature = Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));
  return await crypto.subtle.verify('HMAC', key, signature, body);
}
