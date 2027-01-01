import type { ReactNode } from 'react';
import { Body1, Card, Subtitle1, Title2, makeStyles, tokens } from '@fluentui/react-components';
import { PageTransition } from '../../components/PageTransition';

const useStyles = makeStyles({
  root: {
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    padding: tokens.spacingHorizontalXL,
    background: `radial-gradient(1200px 600px at 0% 0%, color-mix(in srgb, var(--brand-accent) 22%, transparent), transparent),
      radial-gradient(900px 500px at 100% 100%, color-mix(in srgb, var(--brand-primary) 25%, transparent), transparent),
      ${tokens.colorNeutralBackground2}`,
  },
  card: { width: '100%', maxWidth: '420px', padding: tokens.spacingHorizontalXXL, gap: tokens.spacingVerticalL, boxShadow: tokens.shadow16 },
  brand: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  logo: {
    display: 'grid',
    placeItems: 'center',
    width: '32px',
    height: '32px',
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    fontWeight: tokens.fontWeightBold,
  },
  heading: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, '& > *': { margin: 0 } },
  subtitle: { color: tokens.colorNeutralForeground3 },
});

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <div className={styles.root}>
      <PageTransition>
        <Card className={styles.card}>
          <div className={styles.brand}>
            <span className={styles.logo} aria-hidden="true">P</span>
            <Subtitle1>PageZuri</Subtitle1>
          </div>
          <div className={styles.heading}>
            <Title2 as="h1">{title}</Title2>
            <Body1 as="p" className={styles.subtitle}>{subtitle}</Body1>
          </div>
          {children}
        </Card>
      </PageTransition>
    </div>
  );
}
