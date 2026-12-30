import type {
  PageWithSections,
  PublishCheck,
  Section,
  Site,
  SiteFiles,
  SiteSnapshot,
  SnapshotPage,
} from './types.ts';
import { isValidSlug } from './validation.ts';

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

const hasHeading = (section: Section) => section.heading.trim().length > 0;

/** Returns the home page (lowest position if several are flagged), or undefined. */
export function findHomePage(pages: readonly PageWithSections[]): PageWithSections | undefined {
  return [...pages].sort(byPosition).find((page) => page.is_home);
}

/** Pure publishing readiness checks. The site may be published only when every check passes. */
export function runPublishChecks(
  site: Pick<Site, 'name' | 'slug'>,
  pages: readonly PageWithSections[],
  files?: SiteFiles,
): PublishCheck[] {
  const nameOk = site.name.trim().length > 0;
  const generatedHome = !!files?.['index.html']?.trim();
  const sectionHome = findHomePage(pages);
  const home = files ? generatedHome : !!sectionHome;
  const homeContentOk = files
    ? generatedHome
    : !!sectionHome && sectionHome.sections.some((s) => s.visible && hasHeading(s));
  const slugOk = isValidSlug(site.slug);

  return [
    {
      id: 'site-name',
      label: 'Site name',
      passed: nameOk,
      message: nameOk ? 'Site name is set.' : 'Add a site name before publishing.',
    },
    {
      id: 'home-page',
      label: 'Home page',
      passed: home,
      message: home ? 'A home page exists.' : 'Add a home page before publishing.',
    },
    {
      id: 'home-content',
      label: 'Home page content',
      passed: homeContentOk,
      message: homeContentOk
        ? 'The home page has visible content.'
        : 'Add at least one visible section with a heading to the home page.',
    },
    {
      id: 'slug-format',
      label: 'Site address',
      passed: slugOk,
      message: slugOk
        ? 'The site address is valid.'
        : 'Use 3–63 lowercase letters, numbers, and single hyphens for the site address.',
    },
  ];
}

export function allChecksPassed(checks: readonly PublishCheck[]): boolean {
  return checks.every((check) => check.passed);
}

/**
 * Builds the public snapshot: pages ordered by position; only visible sections, ordered by
 * position. Contains no identifiers or owner data.
 */
export function buildSnapshot(
  site: Pick<Site, 'name' | 'theme'>,
  pages: readonly PageWithSections[],
): SiteSnapshot {
  const snapshotPages: SnapshotPage[] = [...pages].sort(byPosition).map((page) => ({
    title: page.title,
    path: page.path,
    isHome: page.is_home,
    sections: page.sections
      .filter((section) => section.visible)
      .sort(byPosition)
      .map((section) => ({
        kind: section.kind,
        heading: section.heading,
        body: section.body,
        data: structuredClone(section.data ?? {}),
      })),
  }));

  return {
    name: site.name.trim(),
    theme: { preset: site.theme.preset, accent: site.theme.accent },
    pages: snapshotPages,
  };
}
