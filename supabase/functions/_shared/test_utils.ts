/** In-memory fakes and fixtures for unit tests. Not imported by production code. */
import type { AuthUser, AuthVerifier } from './auth.ts';
import type { Logger } from './http.ts';
import type { SiteRepository } from './repository.ts';
import type {
  PageWithSections,
  PublishedSiteRecord,
  Section,
  Site,
  SiteFiles,
  SiteSnapshot,
} from './types.ts';

export const OWNER_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
export const SITE_ID = '33333333-3333-4333-8333-333333333333';
export const HOME_PAGE_ID = '44444444-4444-4444-8444-444444444444';
export const SERVICES_PAGE_ID = '55555555-5555-4555-8555-555555555555';

export function makeSite(overrides: Partial<Site> = {}): Site {
  return {
    id: SITE_ID,
    owner_id: OWNER_ID,
    name: 'Northline Cycle Repair',
    slug: 'northline-cycle-repair',
    description: 'Bike repair in Northline.',
    status: 'draft',
    theme: { preset: 'evergreen', accent: 'citrus' },
    current_version_id: null,
    published_snapshot: null,
    published_at: null,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

let sectionCounter = 0;

export function makeSection(overrides: Partial<Section> = {}): Section {
  sectionCounter += 1;
  return {
    id: `section-${sectionCounter}`,
    page_id: HOME_PAGE_ID,
    kind: 'text',
    heading: 'Heading',
    body: 'Body',
    position: 0,
    visible: true,
    data: {},
    ...overrides,
  };
}

export function makePage(overrides: Partial<PageWithSections> = {}): PageWithSections {
  return {
    id: HOME_PAGE_ID,
    site_id: SITE_ID,
    title: 'Home',
    path: 'home',
    position: 0,
    is_home: true,
    sections: [],
    ...overrides,
  };
}

/** A site whose pages pass every publishing check. */
export function makePublishablePages(): PageWithSections[] {
  return [
    makePage({
      id: SERVICES_PAGE_ID,
      title: 'Services',
      path: 'services',
      position: 1,
      is_home: false,
      sections: [
        makeSection({
          page_id: SERVICES_PAGE_ID,
          kind: 'services',
          heading: 'What we fix',
          data: { items: ['Flats', 'Brakes'] },
        }),
      ],
    }),
    makePage({
      sections: [
        makeSection({
          kind: 'contact',
          heading: 'Visit us',
          position: 2,
          data: {
            address: '1 Main St',
            phone: '555-0100',
          },
        }),
        makeSection({ kind: 'hero', heading: 'Fast, friendly repairs', position: 0 }),
        makeSection({ kind: 'text', heading: 'Hidden', position: 1, visible: false }),
      ],
    }),
  ];
}

export class InMemorySiteRepository implements SiteRepository {
  sites = new Map<string, Site>();
  pages = new Map<string, PageWithSections[]>();
  versions = new Map<string, SiteFiles>();
  /** When set, every method rejects with this error. */
  failWith: Error | undefined;

  constructor(sites: Site[] = [], pagesBySite: Record<string, PageWithSections[]> = {}) {
    for (const site of sites) this.sites.set(site.id, structuredClone(site));
    for (const [siteId, pages] of Object.entries(pagesBySite)) {
      this.pages.set(siteId, structuredClone(pages));
    }
  }

  private guard(): void {
    if (this.failWith) throw this.failWith;
  }

  getSite(siteId: string): Promise<Site | null> {
    this.guard();
    const site = this.sites.get(siteId);
    return Promise.resolve(site ? structuredClone(site) : null);
  }

  getPagesWithSections(siteId: string): Promise<PageWithSections[]> {
    this.guard();
    return Promise.resolve(structuredClone(this.pages.get(siteId) ?? []));
  }

  getVersionFiles(versionId: string): Promise<SiteFiles> {
    this.guard();
    return Promise.resolve(structuredClone(this.versions.get(versionId) ?? {}));
  }

  setPublished(siteId: string, snapshot: SiteSnapshot, publishedAt: string): Promise<Site> {
    this.guard();
    const site = this.require(siteId);
    Object.assign(site, {
      status: 'published',
      published_snapshot: structuredClone(snapshot),
      published_at: publishedAt,
    });
    return Promise.resolve(structuredClone(site));
  }

  setUnpublished(siteId: string): Promise<Site> {
    this.guard();
    const site = this.require(siteId);
    Object.assign(site, { status: 'draft', published_snapshot: null, published_at: null });
    return Promise.resolve(structuredClone(site));
  }

  getPublishedBySlug(slug: string): Promise<PublishedSiteRecord | null> {
    this.guard();
    for (const site of this.sites.values()) {
      if (
        site.slug === slug && site.status === 'published' && site.published_snapshot &&
        site.published_at
      ) {
        return Promise.resolve({
          snapshot: structuredClone(site.published_snapshot),
          publishedAt: site.published_at,
        });
      }
    }
    return Promise.resolve(null);
  }

  ping(): Promise<void> {
    this.guard();
    return Promise.resolve();
  }

  private require(siteId: string): Site {
    const site = this.sites.get(siteId);
    if (!site) throw new Error(`No site ${siteId}`);
    return site;
  }
}

/** Accepts tokens present in the map; everything else is invalid. */
export class FakeAuthVerifier implements AuthVerifier {
  constructor(private readonly tokens: Record<string, AuthUser> = {}) {}

  verify(accessToken: string): Promise<AuthUser | null> {
    return Promise.resolve(this.tokens[accessToken] ?? null);
  }
}

export interface CapturingLogger {
  logger: Logger;
  entries: Record<string, unknown>[];
}

export function captureLogs(): CapturingLogger {
  const entries: Record<string, unknown>[] = [];
  return { logger: (entry) => entries.push(entry), entries };
}

export async function readJson<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json()) as T;
}
