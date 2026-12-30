const KEY = 'buildflow:lastSiteId';

/** Remembers the last site opened so the sidebar can link straight back to it. */
export function rememberSite(siteId: string): void {
  window.localStorage.setItem(KEY, siteId);
}

export function lastSiteId(): string | null {
  return window.localStorage.getItem(KEY);
}
