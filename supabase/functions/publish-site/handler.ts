import { type AuthVerifier, extractBearerToken } from '../_shared/auth.ts';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../_shared/errors.ts';
import { jsonResponse, type Logger, withHttp } from '../_shared/http.ts';
import { allChecksPassed, buildSnapshot, runPublishChecks } from '../_shared/publishing.ts';
import type { SiteRepository } from '../_shared/repository.ts';
import type { PublishSiteResponse, Site } from '../_shared/types.ts';
import { parseJsonBody, publishRequestSchema } from '../_shared/validation.ts';

export interface PublishSiteDeps {
  repository: SiteRepository;
  auth: AuthVerifier;
  allowedOrigin: string;
  logger?: Logger;
  /** Wall clock used for `published_at`; injectable for tests. */
  clock?: () => Date;
}

/** POST { siteId, publish } — publish or unpublish a site owned by the caller. */
export function createHandler(deps: PublishSiteDeps): (req: Request) => Promise<Response> {
  const clock = deps.clock ?? (() => new Date());

  return withHttp(
    { methods: ['POST'], allowedOrigin: deps.allowedOrigin, logger: deps.logger },
    async (req) => {
      const token = extractBearerToken(req);
      if (!token) throw new UnauthorizedError('Missing bearer token.');
      const user = await deps.auth.verify(token);
      if (!user) throw new UnauthorizedError('Invalid or expired token.');

      const { siteId, publish } = await parseJsonBody(req, publishRequestSchema);

      const site = await deps.repository.getSite(siteId);
      if (!site) throw new NotFoundError('Site not found.');
      if (site.owner_id !== user.id) {
        throw new ForbiddenError('You do not have access to this site.');
      }

      let updated: Site;
      if (publish) {
        // Sites made with the AI builder publish their current version; others publish sections.
        const files = site.current_version_id
          ? await deps.repository.getVersionFiles(site.current_version_id)
          : undefined;
        const pages = files ? [] : await deps.repository.getPagesWithSections(site.id);
        const checks = runPublishChecks(site, pages, files);
        if (!allChecksPassed(checks)) {
          throw new ValidationError('Site is not ready to publish.', { checks });
        }
        const snapshot = { ...buildSnapshot(site, pages), ...(files ? { files } : {}) };
        updated = await deps.repository.setPublished(site.id, snapshot, clock().toISOString());
      } else {
        updated = await deps.repository.setUnpublished(site.id);
      }

      const body: PublishSiteResponse = {
        siteId: updated.id,
        slug: updated.slug,
        status: updated.status,
        publishedAt: updated.published_at,
      };
      return jsonResponse(body, 200);
    },
  );
}
