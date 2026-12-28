import type { ReactElement, ReactNode } from 'react';
import {
  Body1,
  Button,
  Card,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  Skeleton,
  SkeletonItem,
  Title3,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ArrowClockwiseRegular } from '@fluentui/react-icons';

const useStyles = makeStyles({
  grid: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
  },
  card: { padding: tokens.spacingHorizontalL, gap: tokens.spacingVerticalS },
  empty: {
    alignItems: 'center',
    textAlign: 'center',
    padding: `${tokens.spacingVerticalXXXL} ${tokens.spacingHorizontalXXL}`,
    gap: tokens.spacingVerticalM,
    border: `1px dashed ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  emptyIcon: {
    display: 'grid',
    placeItems: 'center',
    width: '88px',
    height: '88px',
    borderRadius: '50%',
    color: tokens.colorBrandForeground1,
    backgroundColor: tokens.colorBrandBackground2,
    fontSize: '64px',
  },
  emptyBody: { maxWidth: '52ch', color: tokens.colorNeutralForeground3 },
});

export function LoadingCards({ count = 3, label }: { count?: number; label: string }) {
  const styles = useStyles();
  return (
    <div className={styles.grid} aria-busy="true" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} className={styles.card}>
          <Skeleton aria-label={label}>
            <SkeletonItem shape="rectangle" style={{ height: 96, marginBottom: 12 }} />
            <SkeletonItem size={20} style={{ width: '60%', marginBottom: 8 }} />
            <SkeletonItem size={12} style={{ marginBottom: 6 }} />
            <SkeletonItem size={12} style={{ width: '70%' }} />
          </Skeleton>
        </Card>
      ))}
    </div>
  );
}

export function ErrorState({ title, error, onRetry }: { title: string; error: Error; onRetry: () => void }) {
  return (
    <MessageBar intent="error" layout="multiline">
      <MessageBarBody>
        <MessageBarTitle>{title}</MessageBarTitle>
        {error.message}
      </MessageBarBody>
      <MessageBarActions>
        <Button icon={<ArrowClockwiseRegular />} onClick={onRetry}>
          Retry
        </Button>
      </MessageBarActions>
    </MessageBar>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactElement;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <Card className={styles.empty} appearance="filled-alternative">
      <span className={styles.emptyIcon} aria-hidden="true">
        {icon}
      </span>
      <Title3 as="h3">{title}</Title3>
      <Body1 className={styles.emptyBody}>{children}</Body1>
      {action}
    </Card>
  );
}
