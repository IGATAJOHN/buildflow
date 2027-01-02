import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Body1,
  Button,
  Caption1,
  Card,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  Select,
  Spinner,
  Text,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { ArrowUndoRegular, GlobeRegular, HistoryRegular, SendRegular, SparkleRegular } from '@fluentui/react-icons';
import { api } from '../../api';
import { errorMessage, isApiError } from '../../api/errors';
import { GeneratedSiteFrame, type GeneratedLocation } from '../../components/GeneratedSiteFrame';
import { PageHeader } from '../../components/PageHeader';
import { rememberSite } from '../../components/activeSite';
import { EmptyState, ErrorState, LoadingCards } from '../../components/states';
import { countCredits, formatDateTime } from '../../lib/format';
import { listGeneratedPages } from '../../lib/generatedSite';
import { clearIdea, readIdea } from '../../lib/idea';
import { GithubButton } from '../github/GithubButton';
import { useAsync } from '../../lib/useAsync';
import type { SiteFiles, SiteVersion } from '../../types/domain';

const useStyles = makeStyles({
  split: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'minmax(300px, 2fr) minmax(0, 5fr)',
    height: 'max(520px, calc(100vh - 260px))',
    '@media (max-width: 1100px)': { gridTemplateColumns: '1fr', height: 'auto' },
  },
  panel: { padding: tokens.spacingHorizontalM, gap: tokens.spacingVerticalM, minHeight: 0, height: '100%', boxSizing: 'border-box' },
  messages: {
    flex: 1,
    minHeight: '200px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    '@media (max-width: 1100px)': { maxHeight: '45vh' },
  },
  message: { maxWidth: '92%', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  fromUser: {
    alignSelf: 'flex-end',
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusXLarge,
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorNeutralForeground1,
  },
  ideas: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: tokens.spacingVerticalS },
  idea: { textAlign: 'left', justifyContent: 'flex-start' },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  formRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS },
  muted: { color: tokens.colorNeutralForeground3 },
  toolbar: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS },
  frame: {
    flex: 1,
    width: '100%',
    minHeight: '420px',
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: '#fff',
  },
  empty: { flex: 1, display: 'grid', placeItems: 'center' },
});

const IDEAS = [
  'A warm, modern site for my bakery with a menu page',
  'A one-page portfolio for a wedding photographer',
  'A website for my cleaning business, with prices and a WhatsApp button',
];
const HOME: GeneratedLocation = { path: 'index.html' };
const MAX_MESSAGE = 4000;
/** After this long, a request with no answer was cut off and won't finish. */
const ABANDONED_MS = 7 * 60_000;

export function BuilderPage() {
  const { siteId = '' } = useParams();
  // Remount per site so no chat, draft or preview state carries over.
  return <Builder key={siteId} siteId={siteId} />;
}

function Builder({ siteId }: { siteId: string }) {
  const styles = useStyles();
  const navigate = useNavigate();
  const builder = useAsync(() => api.getBuilder(siteId), [siteId]);
  const { setData } = builder;
  const [text, setText] = useState('');
  const [sending, setSending] = useState<{ message: string; label: string }>();
  const [error, setError] = useState<string>();
  const [viewing, setViewing] = useState<{ version: SiteVersion; files: SiteFiles }>();
  const [restoring, setRestoring] = useState(false);
  const [location, setLocation] = useState<GeneratedLocation>(HOME);
  const messagesRef = useRef<HTMLDivElement>(null);

  useEffect(() => rememberSite(siteId), [siteId]);

  const refresh = useCallback(async () => setData(await api.getBuilder(siteId)), [setData, siteId]);

  const data = builder.state.data;
  const last = data?.messages.at(-1);
  // The browser was closed or lost its connection mid-request: the server is still working.
  const waiting = !sending && last?.role === 'user' ? last : undefined;
  const abandoned = waiting && Date.now() - Date.parse(waiting.createdAt) > ABANDONED_MS;

  useEffect(() => {
    if (!waiting || abandoned) return;
    const timer = setInterval(() => void refresh().catch(() => undefined), 5000);
    return () => clearInterval(timer);
  }, [waiting, abandoned, refresh]);

  // Start a new site with what the person typed on the landing page. They still press send.
  const isNew = data?.messages.length === 0;
  useEffect(() => {
    if (isNew) setText((current) => current || readIdea());
  }, [isNew]);

  const messageCount = data?.messages.length ?? 0;
  useEffect(() => {
    const list = messagesRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messageCount, sending]);

  if (builder.state.status === 'loading') {
    return (
      <>
        <PageHeader eyebrow="Loading site" title="Build your site" />
        <LoadingCards count={2} label="Loading your site" />
      </>
    );
  }
  if (builder.state.status === 'error') {
    return (
      <>
        <PageHeader title="Build your site" />
        <ErrorState title="We couldn’t open this site" error={builder.state.error} onRetry={builder.reload} />
      </>
    );
  }

  const { site, messages, versions, credits, creditsResetAt, files: currentFiles } = builder.state.data;
  const files = viewing?.files ?? currentFiles;
  const pages = files ? listGeneratedPages(files) : [];
  const shown = files && Object.hasOwn(files, location.path) ? location : HOME;
  const busy = sending !== undefined || (waiting !== undefined && !abandoned);
  const currentId = site.currentVersionId;
  const outOfCredits = credits < 1 && !busy;

  const send = async (raw: string) => {
    const message = raw.trim();
    if (!message || busy || outOfCredits) return;
    setText('');
    clearIdea();
    setError(undefined);
    setViewing(undefined);
    setSending({ message, label: 'Sending' });
    try {
      await api.sendPrompt(siteId, message, (label) => setSending({ message, label }));
    } catch (err) {
      // A dropped connection doesn't stop the server, so the refreshed chat shows what happened.
      if (!isApiError(err) || err.code !== 'NETWORK_ERROR') {
        setError(errorMessage(err));
        setText(message);
      }
    }
    // Swap the pending message for the stored one in a single update.
    try {
      const next = await api.getBuilder(siteId);
      setData(next);
    } catch (err) {
      setError(errorMessage(err));
    }
    setSending(undefined);
  };

  const view = async (version: SiteVersion) => {
    setError(undefined);
    if (version.id === currentId) return setViewing(undefined);
    try {
      setViewing({ version, files: await api.getVersionFiles(version.id) });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const restore = async (version: SiteVersion) => {
    setRestoring(true);
    setError(undefined);
    try {
      await api.restoreVersion(version.id);
      // Best effort: the GitHub settings show how it went.
      void api.syncGithub(siteId).catch(() => undefined);
      await refresh();
      setViewing(undefined);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setRestoring(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(text);
  };

  return (
    <>
      <PageHeader
        eyebrow={site.name}
        title="Build your site"
        actions={
          <>
            <GithubButton siteId={siteId} suggestedName={site.slug} currentVersionId={currentId} onSiteChanged={() => void refresh().catch(() => undefined)} />
            <Button icon={<GlobeRegular />} disabled={!currentFiles || busy} onClick={() => navigate(`/sites/${site.id}/publish`)}>
              Review &amp; publish
            </Button>
          </>
        }
      />
      {error && (
        <MessageBar intent="error" layout="multiline">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      <div className={styles.split}>
        <Card className={styles.panel} role="region" aria-label="Chat">
          <div className={styles.messages} ref={messagesRef} role="log" aria-label="Conversation" tabIndex={0}>
            {messages.length === 0 && !sending && (
              <div className={styles.ideas}>
                <Text weight="semibold" size={400}>
                  What would you like to build?
                </Text>
                <Body1 className={styles.muted}>Describe your business and the site you want. You can change anything afterwards.</Body1>
                {IDEAS.map((idea) => (
                  <Button key={idea} className={styles.idea} icon={<SparkleRegular />} onClick={() => setText(idea)}>
                    {idea}
                  </Button>
                ))}
              </div>
            )}
            {messages.map((m) => {
              const version = m.versionId ? versions.find((v) => v.id === m.versionId) : undefined;
              return (
                <div key={m.id} className={mergeClasses(styles.message, m.role === 'user' && styles.fromUser)}>
                  <Body1>{m.content}</Body1>
                  {version && (
                    <div>
                      <Button size="small" appearance="transparent" icon={<HistoryRegular />} disabled={busy} onClick={() => void view(version)}>
                        Version {version.number}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
            {sending && (
              <div className={mergeClasses(styles.message, styles.fromUser)}>
                <Body1>{sending.message}</Body1>
              </div>
            )}
            {busy && <Spinner size="tiny" labelPosition="after" label={`${sending?.label ?? 'Still working on your site'}…`} style={{ alignSelf: 'flex-start' }} />}
            {abandoned && <Body1 className={styles.muted}>That request didn’t finish. Please send it again.</Body1>}
          </div>
          {outOfCredits && (
            <MessageBar intent="warning" layout="multiline">
              <MessageBarBody>
                You’ve used all your credits for now. Free ones come back {formatDateTime(creditsResetAt)}. Your site and its versions are safe.
              </MessageBarBody>
              <MessageBarActions>
                <Button appearance="primary" onClick={() => navigate('/credits')}>
                  Upgrade
                </Button>
              </MessageBarActions>
            </MessageBar>
          )}
          <form className={styles.form} onSubmit={submit}>
            <Textarea
              aria-label="Message"
              placeholder={currentFiles ? 'Ask for a change…' : 'Describe the site you want…'}
              value={text}
              maxLength={MAX_MESSAGE}
              rows={3}
              onChange={(_, d) => setText(d.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(text);
                }
              }}
            />
            <div className={styles.formRow}>
              <Caption1 className={styles.muted}>{countCredits(credits)} left</Caption1>
              <Button type="submit" appearance="primary" icon={<SendRegular />} disabled={busy || outOfCredits || !text.trim()}>
                Send
              </Button>
            </div>
          </form>
        </Card>

        <Card className={styles.panel} role="region" aria-label="Preview">
          <div className={styles.toolbar}>
            <Select
              aria-label="Page"
              value={shown.path}
              disabled={pages.length === 0}
              onChange={(_, d) => setLocation({ path: d.value })}
            >
              {pages.length === 0 && <option value="index.html">Home</option>}
              {pages.map((page) => (
                <option key={page.path} value={page.path}>
                  {page.title}
                </option>
              ))}
            </Select>
            <Menu>
              <MenuTrigger disableButtonEnhancement>
                <Button icon={<HistoryRegular />} disabled={versions.length === 0 || busy}>
                  Version history
                </Button>
              </MenuTrigger>
              <MenuPopover>
                <MenuList>
                  {versions.map((version) => (
                    <MenuItem key={version.id} secondaryContent={formatDateTime(version.createdAt)} onClick={() => void view(version)}>
                      Version {version.number}
                      {version.id === currentId ? ' (current)' : ''}: {version.summary.length > 40 ? `${version.summary.slice(0, 40)}…` : version.summary}
                    </MenuItem>
                  ))}
                </MenuList>
              </MenuPopover>
            </Menu>
          </div>
          {viewing && (
            <MessageBar intent="info">
              <MessageBarBody>
                You’re looking at version {viewing.version.number}, not your current site.
              </MessageBarBody>
              <MessageBarActions>
                <Button icon={<ArrowUndoRegular />} disabled={restoring || busy} onClick={() => void restore(viewing.version)}>
                  Restore this version
                </Button>
                <Button appearance="transparent" onClick={() => setViewing(undefined)}>
                  Back to current
                </Button>
              </MessageBarActions>
            </MessageBar>
          )}
          {files ? (
            <GeneratedSiteFrame
              key={viewing?.version.id ?? currentId}
              className={styles.frame}
              title={`Preview of ${site.name}`}
              files={files}
              location={shown}
              onNavigate={setLocation}
            />
          ) : (
            <div className={styles.empty}>
              <EmptyState icon={<SparkleRegular />} title="Your site will appear here">
                Send a message to create the first version. Nothing is public until you publish.
              </EmptyState>
            </div>
          )}
          {files && !viewing && (
            <div>
              <Badge appearance="outline" color="informative">
                {versions.length > 0 ? `Version ${versions[0].number}` : 'Draft'}
              </Badge>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
