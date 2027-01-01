import { useEffect, useMemo, useRef } from 'react';
import { NAVIGATE_MESSAGE, renderGeneratedPage } from '../lib/generatedSite';
import type { SiteFiles } from '../types/domain';

export interface GeneratedLocation {
  path: string;
  hash?: string;
}

/** Shows one page of a generated site in an isolated frame. See lib/generatedSite.ts for the rules. */
export function GeneratedSiteFrame({
  files,
  location,
  onNavigate,
  title,
  className,
}: {
  files: SiteFiles;
  location: GeneratedLocation;
  onNavigate: (location: GeneratedLocation) => void;
  title: string;
  className?: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { path, hash } = location;
  const html = useMemo(() => renderGeneratedPage(files, path, hash), [files, path, hash]);

  useEffect(() => {
    const receive = (event: MessageEvent<unknown>) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const data = event.data as { type?: unknown; path?: unknown; hash?: unknown } | null;
      if (data?.type !== NAVIGATE_MESSAGE || typeof data.path !== 'string') return;
      if (!Object.hasOwn(files, data.path)) return;
      onNavigate({ path: data.path, hash: typeof data.hash === 'string' ? data.hash : '' });
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [files, onNavigate]);

  return (
    <iframe
      ref={frame}
      title={title}
      className={className}
      srcDoc={html}
      // Never add allow-same-origin: it would give generated code access to the user's session.
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
    />
  );
}
