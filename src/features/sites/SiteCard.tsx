import {
  Button,
  Caption1,
  Card,
  CardFooter,
  CardHeader,
  CardPreview,
  Text,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { EditRegular, GlobeRegular } from '@fluentui/react-icons';
import { SitePreview } from '../../components/SitePreview';
import { StatusBadge } from '../../components/StatusBadge';
import { formatShortDate } from '../../lib/format';
import type { SiteSummary } from '../../types/domain';

const useStyles = makeStyles({
  card: { padding: 0, gap: 0, overflow: 'hidden' },
  preview: { padding: tokens.spacingHorizontalM, backgroundColor: tokens.colorNeutralBackground3 },
  thumb: { pointerEvents: 'none', boxShadow: tokens.shadow4 },
  header: { padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalL} 0` },
  description: {
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalL} 0`,
    color: tokens.colorNeutralForeground3,
  },
  meta: {
    display: 'block',
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalL} 0`,
    color: tokens.colorNeutralForeground3,
  },
  footer: { padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalL} ${tokens.spacingVerticalL}` },
});

export function SiteCard({
  site,
  onEdit,
  onPublish,
}: {
  site: SiteSummary;
  onEdit: () => void;
  onPublish: () => void;
}) {
  const styles = useStyles();
  return (
    <Card className={`${styles.card} lift`} aria-label={site.name}>
      <CardPreview className={styles.preview}>
        <SitePreview
          compact
          className={styles.thumb}
          name={site.name}
          theme={site.theme}
          sections={[{ kind: 'hero', heading: site.name, body: site.description, data: {} }]}
        />
      </CardPreview>
      <CardHeader
        className={styles.header}
        header={<Text weight="semibold" size={400}>{site.name}</Text>}
        action={<StatusBadge status={site.status} />}
      />
      <Text className={styles.description}>{site.description || 'No description yet.'}</Text>
      <Caption1 className={styles.meta}>
        {site.slug} · Edited {formatShortDate(site.updatedAt)}
      </Caption1>
      <CardFooter className={styles.footer}>
        <Button appearance="primary" icon={<EditRegular />} onClick={onEdit}>
          Edit site
        </Button>
        <Button appearance="subtle" icon={<GlobeRegular />} onClick={onPublish}>
          Review &amp; publish
        </Button>
      </CardFooter>
    </Card>
  );
}
