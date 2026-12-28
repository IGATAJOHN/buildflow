import type { ReactElement, ReactNode } from 'react';
import { Caption1, Subtitle2, makeStyles, tokens } from '@fluentui/react-components';

const useStyles = makeStyles({
  root: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalM },
  heading: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    margin: 0,
    '& svg': { color: tokens.colorBrandForeground1, fontSize: '20px' },
  },
  hint: { color: tokens.colorNeutralForeground3 },
});

export function SectionTitle({ icon, title, hint }: { icon: ReactElement; title: string; hint?: ReactNode }) {
  const styles = useStyles();
  return (
    <div className={styles.root}>
      <Subtitle2 as="h2" className={styles.heading}>
        {icon}
        {title}
      </Subtitle2>
      {hint && (typeof hint === 'string' ? <Caption1 className={styles.hint}>{hint}</Caption1> : hint)}
    </div>
  );
}
