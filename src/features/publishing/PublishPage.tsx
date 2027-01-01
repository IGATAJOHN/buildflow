import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Body1,
  Button,
  Caption1,
  Card,
  CardHeader,
  Link,
  MessageBar,
  MessageBarBody,
  MessageBarTitle,
  Persona,
  Spinner,
  Tab,
  TabList,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import {
  CheckmarkCircleRegular,
  CheckmarkRegular,
  DismissCircleRegular,
  EditRegular,
  EyeRegular,
  GlobeRegular,
  HistoryRegular,
  OpenRegular,
  RocketRegular,
  TaskListLtrRegular,
  TrayItemRemoveRegular,
} from '@fluentui/react-icons';
import { api } from '../../api';
import { errorMessage } from '../../api/errors';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { GeneratedSiteFrame, type GeneratedLocation } from '../../components/GeneratedSiteFrame';
import { PageHeader } from '../../components/PageHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { SitePreview } from '../../components/SitePreview';
import { StatusBadge } from '../../components/StatusBadge';
import { rememberSite } from '../../components/activeSite';
import { EmptyState, ErrorState, LoadingCards } from '../../components/states';
import { formatDateTime } from '../../lib/format';
import { allChecksPassed, runPublishChecks } from '../../lib/publishChecks';
import { toPublicPages } from '../../lib/publicPages';
import { useAsync } from '../../lib/useAsync';
import type { ActivityKind, PublishCheck } from '../../types/domain';

const useStyles = makeStyles({
  twoColumn: {
    display: 'grid',
    gap: tokens.spacingHorizontalXL,
    gridTemplateColumns: 'minmax(0, 3fr) minmax(280px, 2fr)',
    alignItems: 'start',
    '@media (max-width: 1000px)': { gridTemplateColumns: '1fr' },
  },
  card: { padding: tokens.spacingHorizontalL, gap: tokens.spacingVerticalM },
  column: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  address: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, color: tokens.colorNeutralForeground3 },
  actions: { display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: tokens.spacingHorizontalS },
  check: { padding: tokens.spacingHorizontalM },
  checkValue: { color: tokens.colorNeutralForeground3 },
  passIcon: { color: tokens.colorPaletteGreenForeground1, fontSize: '20px' },
  failIcon: { color: tokens.colorPaletteRedForeground1, fontSize: '20px' },
  muted: { color: tokens.colorNeutralForeground3 },
  frame: { width: '100%', height: '560px', border: `1px solid ${tokens.colorNeutralStroke2}`, borderRadius: tokens.borderRadiusLarge, backgroundColor: '#fff' },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalM },
});

type PublishTab = 'preview' | 'checks' | 'activity';

const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  created: 'Site created',
  edited: 'Draft edited',
  published: 'Published',
  unpublished: 'Unpublished',
};

export function PublishPage() {
  const { siteId = '' } = useParams();
  const styles = useStyles();
  const navigate = useNavigate();
  const content = useAsync(() => api.getSiteContent(siteId), [siteId]);
  const activity = useAsync(() => api.listActivity(siteId), [siteId]);
  const [tab, setTab] = useState<PublishTab>('preview');
  const [previewPath, setPreviewPath] = useState<string>();
  const [generatedLocation, setGeneratedLocation] = useState<GeneratedLocation>({ path: 'index.html' });
  const [busy, setBusy] = useState<'publish' | 'unpublish'>();
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [result, setResult] = useState<{ intent: 'success' | 'error'; title: string; text: string }>();

  useEffect(() => rememberSite(siteId), [siteId]);

  const checks: PublishCheck[] = useMemo(
    () => (content.state.status === 'success' ? runPublishChecks(content.state.data.site, content.state.data.pages, content.state.data.files) : []),
    [content.state],
  );

  if (content.state.status === 'loading') {
    return (
      <>
        <PageHeader eyebrow="Loading site" title="Review before you publish" />
        <LoadingCards count={2} label="Loading publishing review" />
      </>
    );
  }
  if (content.state.status === 'error') {
    return (
      <>
        <PageHeader title="Review before you publish" />
        <ErrorState title="We couldn’t load this site" error={content.state.error} onRetry={content.reload} />
      </>
    );
  }

  const { site, pages, files } = content.state.data;
  const publicPages = toPublicPages(pages);
  const previewed = publicPages.find((p) => p.path === previewPath) ?? publicPages.find((p) => p.isHome);
  const ready = allChecksPassed(checks);
  const isPublished = site.status === 'published';

  const run = async (publish: boolean) => {
    setBusy(publish ? 'publish' : 'unpublish');
    setResult(undefined);
    try {
      const res = await api.publishSite(site.id, publish);
      content.setData((data) => ({ ...data, site: { ...data.site, status: res.status, publishedAt: res.publishedAt } }));
      activity.reload();
      setResult(
        publish
          ? { intent: 'success', title: 'Your site is live', text: `Visitors will see the latest version at ${res.slug} within a minute.` }
          : { intent: 'success', title: 'Your site is offline', text: 'The public address now shows nothing. Your draft is safe.' },
      );
    } catch (error) {
      setResult({ intent: 'error', title: publish ? 'We couldn’t publish your site' : 'We couldn’t unpublish your site', text: errorMessage(error) });
    } finally {
      setBusy(undefined);
      setConfirmUnpublish(false);
    }
  };

  const publishLabel = isPublished ? 'Publish updates' : 'Publish site';
  const publishButton = (
    <Button
      appearance="primary"
      icon={busy === 'publish' ? <Spinner size="tiny" /> : <RocketRegular />}
      disabled={!ready || busy !== undefined}
      onClick={() => void run(true)}
    >
      {publishLabel}
    </Button>
  );

  return (
    <>
      <PageHeader
        eyebrow={site.name}
        title="Review before you publish"
        subtitle="Check the public site, then choose whether to publish the latest draft."
        actions={
          <>
            <Button icon={<EditRegular />} onClick={() => navigate(`/sites/${site.id}/build`)}>
              Back to builder
            </Button>
            {publishButton}
          </>
        }
      />

      {result && (
        <MessageBar intent={result.intent} layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>{result.title}</MessageBarTitle>
            {result.text}
          </MessageBarBody>
        </MessageBar>
      )}
      {!ready && (
        <MessageBar intent="warning">
          <MessageBarBody>
            <MessageBarTitle>Almost ready</MessageBarTitle>
            Resolve the publishing checks below before going live.
          </MessageBarBody>
        </MessageBar>
      )}

      <TabList selectedValue={tab} onTabSelect={(_, d) => setTab(d.value as PublishTab)}>
        <Tab value="preview" icon={<EyeRegular />}>
          Site preview
        </Tab>
        <Tab value="checks" icon={<TaskListLtrRegular />}>
          Publishing checks
        </Tab>
        <Tab value="activity" icon={<HistoryRegular />}>
          Activity
        </Tab>
      </TabList>

      {tab === 'preview' && (
        <div className={styles.twoColumn}>
          <Card className={styles.card}>
            <SectionTitle icon={<GlobeRegular />} title="Public site" hint={<StatusBadge status={site.status} />} />
            <div className={styles.address}>
              <GlobeRegular />
              {isPublished ? (
                <Link href={`/s/${site.slug}`} target="_blank" rel="noreferrer">
                  {site.slug} <OpenRegular />
                </Link>
              ) : (
                <Text>{site.slug}</Text>
              )}
              <Caption1>· Public address</Caption1>
            </div>
            {files ? (
              <GeneratedSiteFrame
                className={styles.frame}
                title={`Preview of ${site.name}`}
                files={files}
                location={generatedLocation}
                onNavigate={setGeneratedLocation}
              />
            ) : (
            <SitePreview
              name={site.name}
              theme={site.theme}
              sections={previewed?.sections ?? []}
              nav={{ pages: publicPages, currentPath: previewed?.path ?? '', onSelect: (p) => setPreviewPath(p.path) }}
            />
            )}
            <Caption1 className={styles.muted}>
              {isPublished && site.publishedAt ? `Live since ${formatDateTime(site.publishedAt)}` : 'Not visible to the public yet'}
            </Caption1>
            <div className={styles.actions}>
              {isPublished && (
                <Button
                  icon={busy === 'unpublish' ? <Spinner size="tiny" /> : <TrayItemRemoveRegular />}
                  disabled={busy !== undefined}
                  onClick={() => setConfirmUnpublish(true)}
                >
                  Unpublish site
                </Button>
              )}
              {publishButton}
            </div>
          </Card>
          <section className={styles.column}>
            <SectionTitle icon={<CheckmarkRegular />} title={ready ? 'Ready to go live' : 'Before you go live'} hint={`${checks.length} checks`} />
            {checks.map((check) => (
              <Card key={check.id} className={styles.check} size="small">
                <CardHeader
                  image={check.passed ? <CheckmarkCircleRegular className={styles.passIcon} /> : <DismissCircleRegular className={styles.failIcon} />}
                  header={<Text weight="semibold">{check.label}</Text>}
                  description={<Caption1 className={styles.checkValue}>{check.value}</Caption1>}
                  action={
                    <Badge appearance="tint" color={check.passed ? 'success' : 'danger'}>
                      {check.passed ? 'Ready' : 'Needs attention'}
                    </Badge>
                  }
                />
              </Card>
            ))}
          </section>
        </div>
      )}

      {tab === 'checks' && (
        <Card className={styles.card}>
          <SectionTitle icon={<TaskListLtrRegular />} title="Publishing checks" />
          <Table aria-label="Publishing checks">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Check</TableHeaderCell>
                <TableHeaderCell>Current value</TableHeaderCell>
                <TableHeaderCell>Requirement</TableHeaderCell>
                <TableHeaderCell>State</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {checks.map((check) => (
                <TableRow key={check.id}>
                  <TableCell>{check.label}</TableCell>
                  <TableCell>{check.value}</TableCell>
                  <TableCell>{check.requirement}</TableCell>
                  <TableCell>
                    <Badge appearance="tint" color={check.passed ? 'success' : 'danger'}>
                      {check.passed ? (check.id === 'slug-format' && isPublished ? 'Published' : 'Ready') : 'Needs attention'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {tab === 'activity' && (
        <section className={styles.column}>
          {activity.state.status === 'loading' && <LoadingCards count={1} label="Loading publishing activity" />}
          {activity.state.status === 'error' && (
            <ErrorState title="We couldn’t load publishing activity" error={activity.state.error} onRetry={activity.reload} />
          )}
          {activity.state.status === 'success' && activity.state.data.length === 0 && (
            <EmptyState icon={<HistoryRegular />} title="No new publishing activity">
              Your latest version is live. New publish and unpublish events will appear here.
            </EmptyState>
          )}
          {activity.state.status === 'success' && activity.state.data.length > 0 && (
            <Card className={styles.card}>
              {activity.state.data.map((event) => (
                <div key={event.id} className={styles.row}>
                  <Persona
                    avatar={{ icon: event.kind === 'published' ? <GlobeRegular /> : event.kind === 'unpublished' ? <TrayItemRemoveRegular /> : <EditRegular />, color: 'brand' }}
                    primaryText={ACTIVITY_LABEL[event.kind]}
                    secondaryText={event.siteName}
                  />
                  <Body1 className={styles.muted}>{formatDateTime(event.at)}</Body1>
                </div>
              ))}
            </Card>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmUnpublish}
        title={`Unpublish ${site.name}?`}
        confirmLabel="Unpublish site"
        busy={busy === 'unpublish'}
        onCancel={() => setConfirmUnpublish(false)}
        onConfirm={() => void run(false)}
      >
        Visitors to <strong>{site.slug}</strong> will no longer see your site. Your draft stays saved, and you can publish
        again at any time.
      </ConfirmDialog>
    </>
  );
}
