/** The PageZuri mark: a page's header, body and footer, joined into a Z. Same drawing as public/favicon.svg. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false" style={{ display: 'block', flexShrink: 0 }}>
      <rect width="64" height="64" rx="14" fill="#176B68" />
      <path d="M33 24h16L31 40H15z" fill="#F2B84B" />
      <path d="M15 14h34v10H15zM15 40h34v10H15z" fill="#fff" />
    </svg>
  );
}
