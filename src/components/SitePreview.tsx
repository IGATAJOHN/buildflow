import { useRef, type CSSProperties } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { CallRegular, CheckmarkCircleRegular, LocationRegular, MailRegular } from '@fluentui/react-icons';
import { themeAccents, themePresets } from '../lib/themePresets';
import type { PublicPage, PublicSection, SiteTheme } from '../types/domain';

/**
 * Renders a business site the way visitors will see it. Used for the editor's live preview,
 * the publish review, the dashboard thumbnails, and the public site route.
 */

const useStyles = makeStyles({
  frame: {
    overflow: 'hidden',
    borderRadius: tokens.borderRadiusXLarge,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: 'var(--site-bg)',
    color: 'var(--site-ink)',
    fontFamily: tokens.fontFamilyBase,
    boxShadow: tokens.shadow8,
  },
  bare: { borderRadius: 0, border: 'none', boxShadow: 'none', minHeight: '100vh' },
  nav: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    padding: '14px 24px',
    backgroundColor: 'var(--site-surface)',
    borderBottom: '1px solid rgba(0,0,0,0.06)',
    fontWeight: 700,
    letterSpacing: '-0.01em',
  },
  navLinks: { display: 'flex', flexWrap: 'wrap', gap: '6px 16px', fontWeight: 500, fontSize: '13px', color: 'var(--site-muted)' },
  navLink: {
    padding: '2px 0',
    border: 'none',
    background: 'none',
    font: 'inherit',
    color: 'inherit',
    textDecoration: 'none',
    cursor: 'pointer',
    ':hover': { textDecoration: 'underline' },
  },
  navLinkCurrent: { color: 'var(--site-ink)', fontWeight: 700 },
  hero: {
    position: 'relative',
    padding: '48px 24px 44px',
    background: 'linear-gradient(135deg, var(--site-band) 0%, color-mix(in srgb, var(--site-band) 70%, var(--site-accent)) 100%)',
    color: 'var(--site-on-band)',
  },
  heroEyebrow: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '11px',
    fontWeight: 600,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    opacity: 0.9,
    '::before': {
      content: '""',
      width: '6px',
      height: '6px',
      borderRadius: '50%',
      backgroundColor: 'var(--site-accent)',
    },
  },
  heroTitle: { margin: '10px 0 8px', fontSize: '30px', lineHeight: 1.1, letterSpacing: '-0.02em', maxWidth: '24ch' },
  heroBody: { margin: 0, maxWidth: '56ch', opacity: 0.92, fontSize: '15px', lineHeight: 1.55 },
  heroCta: {
    display: 'inline-block',
    marginTop: '18px',
    padding: '8px 16px',
    borderRadius: '999px',
    backgroundColor: 'var(--site-accent)',
    color: 'var(--site-on-accent)',
    fontFamily: 'inherit',
    fontWeight: 600,
    fontSize: '13px',
    border: 'none',
    textDecoration: 'none',
    cursor: 'pointer',
  },
  block: { padding: '28px 24px', borderTop: '1px solid rgba(0,0,0,0.05)' },
  blockTitle: { margin: '0 0 6px', fontSize: '20px', letterSpacing: '-0.01em' },
  blockBody: { margin: 0, color: 'var(--site-muted)', lineHeight: 1.55, maxWidth: '60ch' },
  services: {
    listStyle: 'none',
    margin: '16px 0 0',
    padding: 0,
    display: 'grid',
    gap: '10px',
    gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
  },
  service: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 14px',
    borderRadius: '10px',
    backgroundColor: 'var(--site-surface)',
    border: '1px solid rgba(0,0,0,0.06)',
    fontWeight: 500,
    '& svg': { color: 'var(--site-band)', flexShrink: 0 },
  },
  contact: { display: 'flex', flexWrap: 'wrap', gap: '8px 20px', marginTop: '14px', fontSize: '14px' },
  contactItem: { display: 'inline-flex', alignItems: 'center', gap: '6px', '& svg': { color: 'var(--site-band)' } },
  footer: { padding: '16px 24px', fontSize: '12px', color: 'var(--site-muted)', backgroundColor: 'var(--site-surface)' },
  compactHero: { padding: '22px 16px 20px' },
  compactTitle: { fontSize: '18px', margin: '6px 0 4px' },
  compactBody: { fontSize: '12px' },
});

/** Page navigation: real links on the public site (`href`), or page switching in previews (`onSelect`). */
export type SiteNav = { pages: PublicPage[]; currentPath: string } & (
  | { href: (page: PublicPage) => string }
  | { onSelect: (page: PublicPage) => void }
);

export interface SitePreviewProps {
  name: string;
  theme: SiteTheme;
  sections: PublicSection[];
  nav?: SiteNav;
  /** Small, non-interactive thumbnail (hero only). */
  compact?: boolean;
  /** Full-bleed, for the public site route. */
  bare?: boolean;
  className?: string;
}

export function SitePreview({ name, theme, sections, nav, compact, bare, className }: SitePreviewProps) {
  const styles = useStyles();
  const preset = themePresets[theme.preset];
  const accent = themeAccents[theme.accent];
  const vars = {
    '--site-bg': preset.background,
    '--site-surface': preset.surface,
    '--site-ink': preset.ink,
    '--site-muted': preset.muted,
    '--site-band': preset.band,
    '--site-on-band': preset.onBand,
    '--site-accent': accent.color,
    '--site-on-accent': accent.onColor,
  } as CSSProperties;

  const hero = sections.find((s) => s.kind === 'hero');
  const rest = compact ? [] : sections.filter((s) => s !== hero);

  // "Visit us" leads to the contact details: on this page if present, otherwise on another page.
  const contactRef = useRef<HTMLElement>(null);
  const contactIndex = rest.findIndex((s) => s.kind === 'contact');
  const contactPage = nav?.pages.find((p) => p.path !== nav.currentPath && p.sections.some((s) => s.kind === 'contact'));

  const pageLink = (page: PublicPage, label: string, linkClass: string, current?: boolean) => {
    if (!nav) return null;
    const props = { className: linkClass, 'aria-current': current ? ('page' as const) : undefined };
    return 'href' in nav ? (
      <RouterLink key={page.path} to={nav.href(page)} {...props}>
        {label}
      </RouterLink>
    ) : (
      <button key={page.path} type="button" onClick={() => nav.onSelect(page)} {...props}>
        {label}
      </button>
    );
  };

  return (
    <div className={mergeClasses(styles.frame, bare && styles.bare, className)} style={vars} data-testid="site-preview">
      {!compact && (
        <nav className={styles.nav} aria-label={`${name} navigation`}>
          <span>{name}</span>
          {nav && nav.pages.length > 1 && (
            <span className={styles.navLinks}>
              {nav.pages.map((page) => {
                const current = page.path === nav.currentPath;
                return pageLink(page, page.title, mergeClasses(styles.navLink, current && styles.navLinkCurrent), current);
              })}
            </span>
          )}
        </nav>
      )}
      <header className={mergeClasses(styles.hero, compact && styles.compactHero)}>
        <span className={styles.heroEyebrow}>{name}</span>
        <h2 className={mergeClasses(styles.heroTitle, compact && styles.compactTitle)}>
          {hero?.heading ?? name}
        </h2>
        {hero?.body && <p className={mergeClasses(styles.heroBody, compact && styles.compactBody)}>{hero.body}</p>}
        {contactIndex >= 0 ? (
          <button type="button" className={styles.heroCta} onClick={() => contactRef.current?.scrollIntoView({ behavior: 'smooth' })}>
            Visit us
          </button>
        ) : (
          !compact && contactPage && pageLink(contactPage, 'Visit us', styles.heroCta)
        )}
      </header>
      {rest.map((section, index) => (
        <section key={`${section.kind}-${index}`} ref={index === contactIndex ? contactRef : undefined} className={styles.block}>
          <h3 className={styles.blockTitle}>{section.heading}</h3>
          {section.body && <p className={styles.blockBody}>{section.body}</p>}
          {section.kind === 'services' && section.data.items && section.data.items.length > 0 && (
            <ul className={styles.services}>
              {section.data.items.map((item) => (
                <li key={item} className={styles.service}>
                  <CheckmarkCircleRegular fontSize={18} />
                  {item}
                </li>
              ))}
            </ul>
          )}
          {section.kind === 'contact' && (
            <div className={styles.contact}>
              {section.data.address && (
                <span className={styles.contactItem}>
                  <LocationRegular fontSize={16} />
                  {section.data.address}
                </span>
              )}
              {section.data.phone && (
                <span className={styles.contactItem}>
                  <CallRegular fontSize={16} />
                  {section.data.phone}
                </span>
              )}
              {section.data.email && (
                <span className={styles.contactItem}>
                  <MailRegular fontSize={16} />
                  {section.data.email}
                </span>
              )}
            </div>
          )}
        </section>
      ))}
      {!compact && <footer className={styles.footer}>© {name} · Built with Sprout Sites</footer>}
    </div>
  );
}
