import type { Page, PublicPage } from '../types/domain';

/** The draft pages as visitors would see them: hidden sections removed (mirrors buildSnapshot). */
export function toPublicPages(pages: Page[]): PublicPage[] {
  return pages.map((page) => ({
    title: page.title,
    path: page.path,
    isHome: page.isHome,
    sections: page.sections
      .filter((section) => section.visible)
      .map(({ kind, heading, body, data }) => ({ kind, heading, body, data })),
  }));
}
