/** Leaves the app for another website. Separate so tests can replace it. */
export function redirectTo(url: string): void {
  window.location.assign(url);
}
