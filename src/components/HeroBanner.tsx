import type { ReactNode } from 'react';
import { Body1, Card, LargeTitle, makeStyles, tokens } from '@fluentui/react-components';

const useStyles = makeStyles({
  root: {
    position: 'relative',
    overflow: 'hidden',
    padding: `${tokens.spacingVerticalXXXL} ${tokens.spacingHorizontalXXXL}`,
    border: 'none',
    borderRadius: tokens.borderRadiusXLarge,
    color: '#ffffff',
    background: 'linear-gradient(120deg, var(--brand-primary-deep) 0%, var(--brand-primary) 55%, #2F8C7A 100%)',
    boxShadow: tokens.shadow16,
  },
  mesh: { position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', opacity: 0.7 },
  content: { position: 'relative', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  eyebrow: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '12px',
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    opacity: 0.92,
    '::before': {
      content: '""',
      width: '6px',
      height: '6px',
      borderRadius: '50%',
      backgroundColor: 'var(--brand-accent)',
    },
  },
  title: { maxWidth: '24ch', lineHeight: 1.1, letterSpacing: '-0.02em', color: 'inherit' },
  subtitle: { maxWidth: '60ch', opacity: 0.9, color: 'inherit', fontSize: tokens.fontSizeBase400 },
  actions: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalM, marginTop: tokens.spacingVerticalS },
});

export function HeroBanner({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  actions: ReactNode;
}) {
  const styles = useStyles();
  return (
    <Card className={styles.root} appearance="filled-alternative">
      <svg className={styles.mesh} aria-hidden="true" viewBox="0 0 800 400" preserveAspectRatio="none">
        <defs>
          <radialGradient id="hero-m1" cx="0%" cy="0%" r="80%">
            <stop offset="0%" stopColor="var(--brand-accent)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--brand-accent)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hero-m2" cx="100%" cy="100%" r="80%">
            <stop offset="0%" stopColor="var(--brand-primary-light)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--brand-primary-light)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="800" height="400" fill="url(#hero-m1)" />
        <rect width="800" height="400" fill="url(#hero-m2)" />
      </svg>
      <div className={styles.content}>
        <span className={styles.eyebrow}>{eyebrow}</span>
        <LargeTitle as="h1" className={styles.title}>
          {title}
        </LargeTitle>
        <Body1 className={styles.subtitle}>{subtitle}</Body1>
        <div className={styles.actions}>{actions}</div>
      </div>
    </Card>
  );
}
