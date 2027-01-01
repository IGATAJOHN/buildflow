import { useMemo, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Body1,
  Button,
  Caption1,
  Card,
  Input,
  Persona,
  Skeleton,
  SkeletonItem,
  Text,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import {
  AddRegular,
  ArrowRightRegular,
  CheckmarkCircleRegular,
  DocumentEditRegular,
  EditRegular,
  GlobeRegular,
  GridRegular,
  HistoryRegular,
  SearchRegular,
  TrayItemRemoveRegular,
  WebAssetRegular,
} from '@fluentui/react-icons';
import { api } from '../../api';
import { useAuth } from '../../app/AuthProvider';
import { HeroBanner } from '../../components/HeroBanner';
import { SectionTitle } from '../../components/SectionTitle';
import { rememberSite } from '../../components/activeSite';
import { EmptyState, ErrorState, LoadingCards } from '../../components/states';
import { formatDateTime, greeting } from '../../lib/format';
import { useAsync, type AsyncState } from '../../lib/useAsync';
import type { ActivityEvent, ActivityKind, SiteSummary } from '../../types/domain';
import { CreateSiteDialog } from './CreateSiteDialog';
import { SiteCard } from './SiteCard';

const useStyles = makeStyles({
  kpis: { display: 'grid', gap: tokens.spacingHorizontalL, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' },
  kpi: { padding: tokens.spacingHorizontalL, gap: tokens.spacingVerticalXS },
  kpiLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    color: tokens.colorNeutralForeground3,
    '& svg': { color: tokens.colorBrandForeground1, fontSize: '20px' },
  },
  kpiValue: { fontSize: '32px', fontWeight: tokens.fontWeightBold, lineHeight: 1.1, letterSpacing: '-0.02em' },
  kpiNote: { color: tokens.colorNeutralForeground3 },
  kpiUp: { color: tokens.colorPaletteGreenForeground1 },
  grid: { display: 'grid', gap: tokens.spacingHorizontalL, gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' },
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  search: { width: '240px', maxWidth: '100%' },
  activity: { padding: tokens.spacingHorizontalL, gap: tokens.spacingVerticalM },
  activityRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalM },
  muted: { color: tokens.colorNeutralForeground3 },
});

const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  created: 'Site created',
  edited: 'Draft edited',
  published: 'Published',
  unpublished: 'Unpublished',
};

const ACTIVITY_ICON: Record<ActivityKind, ReactElement> = {
  created: <AddRegular />,
  edited: <EditRegular />,
  published: <GlobeRegular />,
  unpublished: <TrayItemRemoveRegular />,
};

export function SitesDashboardPage() {
  const styles = useStyles();
  const navigate = useNavigate();
  const { user } = useAuth();
  const sites = useAsync(() => api.listSites(), []);
  const activity = useAsync(() => api.listActivity(), []);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');

  const firstName = user?.name.split(' ')[0] ?? 'there';
  const list = useMemo(() => (sites.state.status === 'success' ? sites.state.data : []), [sites.state]);
  const published = list.filter((s) => s.status === 'published').length;
  const latest = list[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? list.filter((s) => s.name.toLowerCase().includes(q) || s.slug.includes(q)) : list;
  }, [list, query]);

  const open = (site: SiteSummary, view: 'build' | 'publish') => {
    rememberSite(site.id);
    navigate(`/sites/${site.id}/${view}`);
  };

  return (
    <>
      <HeroBanner
        eyebrow="Workspace overview"
        title={`${greeting()}, ${firstName}`}
        subtitle="Your business websites, all in one place. Pick up a draft where you left off, or start a new site in a minute."
        actions={
          <>
            <Button appearance="primary" size="large" icon={<AddRegular />} onClick={() => setCreating(true)}>
              Create a site
            </Button>
            {latest && (
              <Button
                size="large"
                appearance="secondary"
                icon={<ArrowRightRegular />}
                iconPosition="after"
                onClick={() => open(latest, 'build')}
              >
                Resume {latest.name}
              </Button>
            )}
          </>
        }
      />

      {sites.state.status === 'success' && list.length > 0 && (
        <div className={styles.kpis}>
          <Kpi icon={<WebAssetRegular />} label="Your websites" value={list.length} note="Across your workspace" />
          <Kpi icon={<CheckmarkCircleRegular />} label="Published" value={published} note="Visible to customers" up />
          <Kpi icon={<DocumentEditRegular />} label="Drafts" value={list.length - published} note="Ready when you are" />
        </div>
      )}

      <section className={styles.section}>
        <SectionTitle
          icon={<GridRegular />}
          title="Your websites"
          hint={
            list.length > 0 ? (
              <Input
                className={styles.search}
                contentBefore={<SearchRegular />}
                placeholder="Search sites"
                aria-label="Search sites"
                value={query}
                onChange={(_, d) => setQuery(d.value)}
              />
            ) : undefined
          }
        />
        {sites.state.status === 'loading' && <LoadingCards count={4} label="Loading your websites" />}
        {sites.state.status === 'error' && (
          <ErrorState title="We couldn’t load your websites" error={sites.state.error} onRetry={sites.reload} />
        )}
        {sites.state.status === 'success' && list.length === 0 && (
          <EmptyState
            icon={<WebAssetRegular />}
            title="Create your first website"
            action={
              <Button appearance="primary" icon={<AddRegular />} onClick={() => setCreating(true)}>
                Create a site
              </Button>
            }
          >
            Pick a name and a public address, then describe the site you want and watch it take shape. Nothing is public
            until you publish.
          </EmptyState>
        )}
        {sites.state.status === 'success' && list.length > 0 && filtered.length === 0 && (
          <Body1 className={styles.muted}>No sites match “{query}”.</Body1>
        )}
        {filtered.length > 0 && (
          <div className={styles.grid}>
            {filtered.map((site) => (
              <SiteCard key={site.id} site={site} onEdit={() => open(site, 'build')} onPublish={() => open(site, 'publish')} />
            ))}
          </div>
        )}
      </section>

      <section className={styles.section}>
        <SectionTitle icon={<HistoryRegular />} title="Recent activity" hint={activity.state.status === 'loading' ? 'Updating' : undefined} />
        <ActivityList state={activity.state} onRetry={activity.reload} />
      </section>

      <CreateSiteDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(site) => {
          setCreating(false);
          open(site, 'build');
        }}
      />
    </>
  );
}

function Kpi({ icon, label, value, note, up }: { icon: ReactElement; label: string; value: number; note: string; up?: boolean }) {
  const styles = useStyles();
  return (
    <Card className={styles.kpi}>
      <Caption1 className={styles.kpiLabel}>
        {icon}
        {label}
      </Caption1>
      <span className={styles.kpiValue}>{value}</span>
      <Caption1 className={up ? styles.kpiUp : styles.kpiNote}>{note}</Caption1>
    </Card>
  );
}

function ActivityList({ state, onRetry }: { state: AsyncState<ActivityEvent[]>; onRetry: () => void }) {
  const styles = useStyles();
  if (state.status === 'loading') {
    return (
      <Card className={styles.activity} aria-busy="true" aria-label="Loading recent site activity">
        <Skeleton aria-label="Loading recent site activity">
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
              <SkeletonItem shape="circle" size={32} />
              <SkeletonItem size={16} style={{ width: `${60 - i * 10}%` }} />
            </div>
          ))}
        </Skeleton>
      </Card>
    );
  }
  if (state.status === 'error') {
    return <ErrorState title="We couldn’t load recent activity" error={state.error} onRetry={onRetry} />;
  }
  if (state.data.length === 0) {
    return (
      <EmptyState icon={<HistoryRegular />} title="No activity yet">
        Edits, publishes, and new sites will appear here as you work.
      </EmptyState>
    );
  }
  return (
    <Card className={styles.activity}>
      {state.data.map((event) => (
        <div key={event.id} className={styles.activityRow}>
          <Persona
            avatar={{ icon: ACTIVITY_ICON[event.kind], color: 'brand' }}
            primaryText={event.siteName}
            secondaryText={ACTIVITY_LABEL[event.kind]}
          />
          <Text size={200} className={styles.muted}>
            {formatDateTime(event.at)}
          </Text>
        </div>
      ))}
    </Card>
  );
}
