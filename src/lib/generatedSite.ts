import type { SiteFiles } from '../types/domain';

/**
 * Generated sites are untrusted code. They only ever run in an iframe sandboxed without
 * `allow-same-origin`, so they can't reach the BuildFlow page, its storage, or the user's session.
 * This policy also blocks network requests and remote scripts.
 */
const POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com data:',
  'img-src https: data:',
  'media-src https:',
  'frame-src https://www.google.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com',
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

export const NAVIGATE_MESSAGE = 'buildflow:navigate';

/** Turns links between pages into messages, because a srcdoc page has no address of its own. */
const BRIDGE = `document.addEventListener('click',function(e){
var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href').trim();
if(h.charAt(0)==='#'){e.preventDefault();var t=h.length>1&&document.getElementById(h.slice(1));if(t)t.scrollIntoView({behavior:'smooth'});else scrollTo(0,0);return}
var m=/^(?:\\.?\\/)?([a-z0-9-]+\\.html)?(?:#([\\w-]+))?$/.exec(h);
if(m){e.preventDefault();parent.postMessage({type:'${NAVIGATE_MESSAGE}',path:m[1]||'index.html',hash:m[2]||''},'*');return}
if(/^(https?:|mailto:|tel:)/i.test(h)){a.target='_blank';a.rel='noopener noreferrer';return}
e.preventDefault()});`;

const localName = (reference: string | null) => reference?.trim().replace(/^\.?\//, '').replace(/[?#].*$/, '') ?? '';
const isRemote = (reference: string | null) => /^([a-z]+:)?\/\//i.test(reference?.trim() ?? '');

/** Combines a page with the site's own CSS and JavaScript into one self-contained document. */
export function renderGeneratedPage(files: SiteFiles, path: string, hash = ''): string {
  const doc = new DOMParser().parseFromString(files[path] ?? '', 'text/html');
  doc.querySelectorAll('base, meta[http-equiv]').forEach((node) => node.remove());

  doc.querySelectorAll<HTMLLinkElement>('link[href]').forEach((link) => {
    const href = link.getAttribute('href');
    if (isRemote(href)) return;
    const css = link.relList.contains('stylesheet') ? files[localName(href)] : undefined;
    if (css === undefined) return link.remove();
    const style = doc.createElement('style');
    style.textContent = css.replace(/<\/style/gi, '<\\/style');
    link.replaceWith(style);
  });

  const addScript = (code: string) => {
    const script = doc.createElement('script');
    script.textContent = code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
    doc.body.append(script);
  };
  // Moved to the end of the page so scripts written for `defer` still find their elements.
  doc.querySelectorAll('script[src]').forEach((script) => {
    const code = isRemote(script.getAttribute('src')) ? undefined : files[localName(script.getAttribute('src'))];
    script.remove();
    if (code !== undefined) addScript(code);
  });
  addScript(BRIDGE);
  if (/^[\w-]+$/.test(hash)) addScript(`document.getElementById('${hash}')?.scrollIntoView();`);

  const policy = doc.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = POLICY;
  doc.head.prepend(policy);
  return `<!doctype html>\n${doc.documentElement.outerHTML}`;
}

export interface GeneratedPage {
  path: string;
  title: string;
}

/** The site's pages, home first. */
export function listGeneratedPages(files: SiteFiles): GeneratedPage[] {
  return Object.keys(files)
    .filter((path) => path.endsWith('.html'))
    .sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)))
    .map((path) => {
      const name = path.replace(/\.html$/, '').replace(/-/g, ' ');
      return { path, title: path === 'index.html' ? 'Home' : name.charAt(0).toUpperCase() + name.slice(1) };
    });
}
