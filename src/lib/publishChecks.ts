import type { Page, PublishCheck, SiteSummary } from '../types/domain';
import { isValidSlug } from './slug';

/**
 * Client-side mirror of the publish-site Edge Function checks
 * (supabase/functions/_shared/publishing.ts). The server remains authoritative.
 */
export function runPublishChecks(site: Pick<SiteSummary, 'name' | 'slug'>, pages: Page[]): PublishCheck[] {
  const home = [...pages].sort((a, b) => a.position - b.position).find((p) => p.isHome);
  const visible = home?.sections.filter((s) => s.visible && s.heading.trim().length > 0) ?? [];
  const nameOk = site.name.trim().length > 0;
  const slugOk = isValidSlug(site.slug);

  return [
    {
      id: 'site-name',
      label: 'Site name',
      value: site.name.trim() || 'Not set',
      requirement: 'Present',
      passed: nameOk,
    },
    {
      id: 'home-page',
      label: 'Home page',
      value: home ? home.title : 'Missing',
      requirement: 'A home page exists',
      passed: Boolean(home),
    },
    {
      id: 'home-content',
      label: 'Home page content',
      value: visible.length > 0 ? describeSections(visible.map((s) => s.kind)) : 'No visible sections',
      requirement: 'At least one visible section',
      passed: visible.length > 0,
    },
    {
      id: 'slug-format',
      label: 'Public address',
      value: site.slug,
      requirement: 'Unique platform slug',
      passed: slugOk,
    },
  ];
}

export function allChecksPassed(checks: PublishCheck[]): boolean {
  return checks.every((c) => c.passed);
}

function describeSections(kinds: string[]): string {
  const names = kinds.map((k) => k.charAt(0).toUpperCase() + k.slice(1));
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1].toLowerCase()}`;
}
