import type { Section, SectionKind } from '../../types/domain';

export const SECTION_KINDS: SectionKind[] = ['hero', 'services', 'contact', 'text'];
export const KIND_LABEL: Record<SectionKind, string> = { hero: 'Hero', services: 'Services', contact: 'Contact', text: 'Text' };
export const KIND_HINT: Record<SectionKind, string> = {
  hero: 'Introductory banner',
  services: 'What you offer',
  contact: 'How to reach you',
  text: 'Free-form text',
};

/**
 * Section ids after moving one section up (-1) or down (+1), or undefined when it can't move.
 * The hero is always drawn first, so it stays put and nothing moves above it.
 */
export function movedOrder(sections: Section[], id: string, offset: -1 | 1): string[] | undefined {
  const from = sections.findIndex((s) => s.id === id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= sections.length) return undefined;
  if (sections[from].kind === 'hero' || sections[to].kind === 'hero') return undefined;
  const ids = sections.map((s) => s.id);
  [ids[from], ids[to]] = [ids[to], ids[from]];
  return ids;
}
