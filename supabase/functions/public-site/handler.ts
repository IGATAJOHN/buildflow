import { NotFoundError } from '../_shared/errors.ts';
import { jsonResponse, type Logger, withHttp } from '../_shared/http.ts';
import type { SiteRepository } from '../_shared/repository.ts';
import type { PublicSiteResponse } from '../_shared/types.ts';
import { isValidSlug } from '../_shared/validation.ts';

export interface PublicSiteDeps {
  repository: Pick<SiteRepository, 'getPublishedBySlug'>;
  allowedOrigin: string;
  logger?: Logger;
}

/** GET ?slug= — the published snapshot of a site. No auth; drafts are never returned. */
export function createHandler(deps: PublicSiteDeps): (req: Request) => Promise<Response> {
  return withHttp(
    { methods: ['GET'], allowedOrigin: deps.allowedOrigin, logger: deps.logger },
    async (req) => {
      const slug = new URL(req.url).searchParams.get('slug');
      // Invalid slugs are reported as NOT_FOUND so the endpoint reveals nothing about drafts.
      if (!isValidSlug(slug)) throw new NotFoundError('Site not found.');

      const record = await deps.repository.getPublishedBySlug(slug);
      if (!record) throw new NotFoundError('Site not found.');

      // Explicit field picking: only snapshot content leaves the server.
      const body: PublicSiteResponse = {
        name: record.snapshot.name,
        theme: record.snapshot.theme,
        pages: record.snapshot.pages,
        ...(record.snapshot.files ? { files: record.snapshot.files } : {}),
        publishedAt: record.publishedAt,
      };
      // The CDN in front may reuse this for a minute, so publishing can take that long to show.
      return jsonResponse(body, 200, {
        'Cache-Control': 'public, max-age=0, s-maxage=60, must-revalidate',
      });
    },
  );
}
