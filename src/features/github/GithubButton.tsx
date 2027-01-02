import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Body1,
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Divider,
  Field,
  Input,
  Link,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  Radio,
  RadioGroup,
  Select,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { BranchRegular } from '@fluentui/react-icons';
import { api } from '../../api';
import { errorMessage } from '../../api/errors';
import { ErrorState } from '../../components/states';
import { formatDateTime } from '../../lib/format';
import { redirectTo } from '../../lib/redirect';
import type { GithubState } from '../../types/domain';

const useStyles = makeStyles({
  content: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, minHeight: '120px' },
  row: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: tokens.spacingHorizontalS },
  muted: { color: tokens.colorNeutralForeground3 },
});

/** Opens the GitHub settings of a site, and keeps an eye on changes coming in from GitHub. */
export function GithubButton({
  siteId,
  suggestedName,
  currentVersionId,
  onSiteChanged,
}: {
  siteId: string;
  /** For a new repository. */
  suggestedName: string;
  currentVersionId: string | null;
  /** Called when a sync gave the site a new version. */
  onSiteChanged: () => void;
}) {
  const styles = useStyles();
  // GitHub sends people back to ?github=open.
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get('github') === 'open');
  const [state, setState] = useState<GithubState>();
  const [loadError, setLoadError] = useState<Error>();
  const [actionError, setActionError] = useState<string | undefined>(
    (useLocation().state as { githubProblem?: string } | null)?.githubProblem ?? undefined,
  );
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState('');
  const [newName, setNewName] = useState(suggestedName);
  const [visibility, setVisibility] = useState('private');

  const load = useCallback(async () => {
    try {
      setState(await api.getGithub(siteId));
      setLoadError(undefined);
    } catch (err) {
      setLoadError(err instanceof Error ? err : new Error(errorMessage(err)));
    }
  }, [siteId]);

  useEffect(() => void load(), [load, currentVersionId]);

  const link = state?.link;
  const syncing = busy || Boolean(link?.syncing);
  const linked = Boolean(link);
  useEffect(() => {
    if (!linked) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, syncing ? 2000 : 10_000);
    return () => clearInterval(timer);
  }, [linked, syncing, load]);

  const latest = useRef({ currentVersionId, onSiteChanged });
  useEffect(() => {
    latest.current = { currentVersionId, onSiteChanged };
  });
  const syncedVersionId = link?.lastVersionId;
  useEffect(() => {
    if (syncedVersionId && syncedVersionId !== latest.current.currentVersionId) latest.current.onSiteChanged();
  }, [syncedVersionId]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setActionError(undefined);
    try {
      await action();
      await load();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const goToGithub = (options?: Parameters<typeof api.connectGithub>[1]) =>
    run(async () => redirectTo(await api.connectGithub(siteId, options)));

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (next) void load();
    else if (params.has('github')) setParams({}, { replace: true });
  };

  const connection = state?.connection;
  const repositories = connection?.repositories ?? [];
  // The server applies the same rule.
  const nameProblem =
    newName && !/^(?!\.+$)(?!.*\.git$)[\w.-]+$/i.test(newName) ? 'Use letters, numbers, hyphens, dots and underscores.' : undefined;
  const attention = link?.status === 'conflict' || link?.status === 'error';

  return (
    <Dialog open={open} onOpenChange={(_, d) => changeOpen(d.open)}>
      <DialogTrigger disableButtonEnhancement>
        <Button icon={<BranchRegular />}>{attention ? 'GitHub: needs attention' : link ? 'GitHub: linked' : 'GitHub'}</Button>
      </DialogTrigger>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>GitHub</DialogTitle>
          <DialogContent className={styles.content}>
            {actionError && (
              <MessageBar intent="error" layout="multiline">
                <MessageBarBody>{actionError}</MessageBarBody>
              </MessageBar>
            )}
            {!state && !loadError && <Spinner label="Loading GitHub settings" />}
            {!state && loadError && <ErrorState title="We couldn’t load your GitHub settings" error={loadError} onRetry={() => void load()} />}

            {state && !link && !connection && (
              <>
                <Body1>
                  Link this site to a repository to work on its code yourself. Changes sync both ways: PageZuri commits each
                  new version, and your pushes appear here.
                </Body1>
                <div>
                  <Button appearance="primary" disabled={busy} onClick={() => void goToGithub()}>
                    Connect GitHub
                  </Button>
                </div>
              </>
            )}

            {state && !link && connection && (
              <>
                <Body1>Connected as {connection.login}.</Body1>
                <Field
                  label="New repository name"
                  validationState={nameProblem ? 'error' : 'none'}
                  validationMessage={nameProblem}
                  hint="We’ll create it in your GitHub account and add this site’s files."
                >
                  <Input
                    value={newName}
                    maxLength={100}
                    disabled={busy}
                    onChange={(_, d) => setNewName(d.value.replace(/\s/g, '-'))}
                  />
                </Field>
                <Field label="Who can see it">
                  <RadioGroup layout="horizontal" value={visibility} disabled={busy} onChange={(_, d) => setVisibility(d.value)}>
                    <Radio value="private" label="Only you (private)" />
                    <Radio value="public" label="Everyone (public)" />
                  </RadioGroup>
                </Field>
                <div>
                  <Button
                    appearance="primary"
                    disabled={busy || !newName || Boolean(nameProblem)}
                    onClick={() => void goToGithub({ create: { name: newName, private: visibility === 'private' } })}
                  >
                    Create repository
                  </Button>
                </div>
                <Divider>or use one you already have</Divider>
                {repositories.length > 0 ? (
                  <>
                    <Field label="Repository" hint="Use an empty one, or one with your HTML, CSS and JavaScript files at the top level.">
                      <Select value={chosen} disabled={busy} onChange={(_, d) => setChosen(d.value)}>
                        <option value="">Choose a repository</option>
                        {repositories.map((repo) => (
                          <option key={repo.id} value={repo.id}>
                            {repo.name} ({repo.private ? 'private' : 'public'})
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <div>
                      <Button
                        disabled={busy || !chosen}
                        onClick={() => void run(() => api.linkGithub(siteId, Number(chosen)))}
                      >
                        Link repository
                      </Button>
                    </div>
                  </>
                ) : (
                  <Body1>PageZuri can’t use any of your repositories yet. Choose which ones it may use.</Body1>
                )}
                <div className={styles.row}>
                  <Button disabled={busy} onClick={() => void goToGithub({ install: true })}>
                    Choose repositories on GitHub
                  </Button>
                  <Button disabled={busy} onClick={() => void goToGithub()}>
                    Refresh list
                  </Button>
                </div>
              </>
            )}

            {link && (
              <>
                <div className={styles.row}>
                  <Link href={`https://github.com/${link.repoName}`} target="_blank" rel="noreferrer">
                    {link.repoName}
                  </Link>
                  {syncing ? (
                    <Spinner size="tiny" labelPosition="after" label="Syncing…" />
                  ) : (
                    link.status === 'idle' && <Badge appearance="tint" color="success">Up to date</Badge>
                  )}
                </div>
                {link.syncedAt && <Caption1 className={styles.muted}>Last synced {formatDateTime(link.syncedAt)}</Caption1>}
                {!syncing && link.status === 'waiting' && <Body1>{link.message}</Body1>}
                {!syncing && link.status === 'error' && (
                  <MessageBar intent="error" layout="multiline">
                    <MessageBarBody>{link.message}</MessageBarBody>
                  </MessageBar>
                )}
                {!syncing && link.status === 'conflict' && (
                  <MessageBar intent="warning" layout="multiline">
                    <MessageBarBody>
                      {link.message} Which copy should we keep? The other stays in your version history or on GitHub.
                    </MessageBarBody>
                    <MessageBarActions>
                      <Button onClick={() => void run(() => api.syncGithub(siteId, 'github'))}>Keep GitHub’s</Button>
                      <Button onClick={() => void run(() => api.syncGithub(siteId, 'pagezuri'))}>Keep PageZuri’s</Button>
                    </MessageBarActions>
                  </MessageBar>
                )}
                <Caption1 className={styles.muted}>
                  HTML, CSS and JavaScript files at the top level of the main branch sync. Other files are left alone. Changes from
                  GitHub go live when you publish.
                </Caption1>
              </>
            )}
          </DialogContent>
          <DialogActions fluid>
            {link && (
              <>
                <Button disabled={syncing} onClick={() => void run(() => api.unlinkGithub(siteId))}>
                  Unlink
                </Button>
                <Button disabled={syncing} onClick={() => void run(() => api.syncGithub(siteId))}>
                  Sync now
                </Button>
              </>
            )}
            <DialogTrigger disableButtonEnhancement>
              <Button appearance={link ? 'primary' : 'secondary'}>Close</Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
