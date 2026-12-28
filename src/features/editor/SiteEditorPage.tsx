import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Caption1,
  Card,
  CardHeader,
  Field,
  Input,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  Radio,
  RadioGroup,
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
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import {
  AddRegular,
  ArrowClockwiseRegular,
  ColorRegular,
  DocumentAddRegular,
  DocumentMultipleRegular,
  EditRegular,
  EyeOffRegular,
  EyeRegular,
  GlobeRegular,
  HomeRegular,
  SaveRegular,
} from '@fluentui/react-icons';
import { api } from '../../api';
import { errorMessage } from '../../api/errors';
import { PageHeader } from '../../components/PageHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { SitePreview } from '../../components/SitePreview';
import { rememberSite } from '../../components/activeSite';
import { EmptyState, ErrorState, LoadingCards } from '../../components/states';
import { formatShortDate } from '../../lib/format';
import { themeAccents, themePresets } from '../../lib/themePresets';
import { useAsync } from '../../lib/useAsync';
import type { Page, Section, SectionKind, SiteTheme, ThemeAccent, ThemePreset } from '../../types/domain';
import { SectionEditor, headingValidation, normalizeSection } from './SectionEditor';
import {
  applyDraft,
  editSection,
  emptyDraft,
  finishSaving,
  mergeSaved,
  sectionState,
  startSaving,
  type DraftState,
  type SectionSaveState,
} from './draftState';

const useStyles = makeStyles({
  split: {
    display: 'grid',
    gap: tokens.spacingHorizontalXL,
    gridTemplateColumns: 'minmax(320px, 5fr) minmax(320px, 6fr)',
    alignItems: 'start',
    '@media (max-width: 1100px)': { gridTemplateColumns: '1fr' },
  },
  column: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, minWidth: 0 },
  sectionList: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  sectionCard: { cursor: 'pointer' },
  selected: { outline: `2px solid ${tokens.colorBrandStroke1}`, outlineOffset: '-1px' },
  sectionMeta: { color: tokens.colorNeutralForeground3 },
  editorCard: { padding: tokens.spacingHorizontalL, gap: tokens.spacingVerticalM },
  previewCard: { padding: tokens.spacingHorizontalL, gap: tokens.spacingVerticalM, position: 'sticky', top: '76px' },
  meta: { color: tokens.colorNeutralForeground3 },
  addPage: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'flex-end', flexWrap: 'wrap' },
  themeGrid: { display: 'grid', gap: tokens.spacingHorizontalXL, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' },
  swatch: { display: 'inline-block', width: '14px', height: '14px', borderRadius: '4px', marginRight: '8px', verticalAlign: 'middle' },
});

const KIND_LABEL: Record<SectionKind, string> = { hero: 'Hero', services: 'Services', contact: 'Contact', text: 'Text' };
const KIND_HINT: Record<SectionKind, string> = {
  hero: 'Introductory banner',
  services: 'What you offer',
  contact: 'How to reach you',
  text: 'Free-form text',
};

type EditorTab = 'home' | 'pages' | 'theme';

export function SiteEditorPage() {
  const { siteId = '' } = useParams();
  const styles = useStyles();
  const navigate = useNavigate();
  const content = useAsync(() => api.getSiteContent(siteId), [siteId]);
  const [tab, setTab] = useState<EditorTab>('home');
  const [draft, setDraft] = useState<DraftState>(emptyDraft);
  const [selectedId, setSelectedId] = useState<string>();
  const [saveError, setSaveError] = useState<string>();

  useEffect(() => {
    rememberSite(siteId);
    setDraft(emptyDraft);
    setSelectedId(undefined);
    setSaveError(undefined);
  }, [siteId]);

  const dirtyIds = Object.keys(draft.edits);
  const hasUnsaved = dirtyIds.length > 0;

  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsaved]);

  const pages = useMemo(
    () => (content.state.status === 'success' ? applyDraft(content.state.data.pages, draft) : []),
    [content.state, draft],
  );
  const home = pages.find((p) => p.isHome);
  const homeSections = home?.sections ?? [];
  const selected = homeSections.find((s) => s.id === selectedId) ?? homeSections[0];

  const saveAll = async () => {
    const sent = dirtyIds.map((id) => draft.edits[id]);
    const blocked = sent.filter((s) => headingValidation(s.heading).state === 'error');
    if (blocked.length > 0) {
      setSaveError(`Add a heading to the ${KIND_LABEL[blocked[0].kind].toLowerCase()} section before saving.`);
      return;
    }
    setSaveError(undefined);
    setDraft((d) => startSaving(d, dirtyIds));
    const results = await Promise.allSettled(
      sent.map((section) => {
        const clean = normalizeSection(section);
        return api.updateSection(section.id, {
          heading: clean.heading,
          body: clean.body,
          visible: clean.visible,
          data: clean.data,
        });
      }),
    );
    const saved: Section[] = [];
    const failed: string[] = [];
    let firstError: unknown;
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') saved.push(result.value);
      else {
        failed.push(sent[i].id);
        firstError ??= result.reason;
      }
    });
    content.setData((data) => ({ ...data, pages: mergeSaved(data.pages, saved) }));
    setDraft((d) => finishSaving(d, sent, failed));
    if (failed.length > 0) {
      const names = failed
        .map((id) => sent.find((s) => s.id === id))
        .map((s) => (s ? KIND_LABEL[s.kind].toLowerCase() : 'a'))
        .join(', ');
      setSaveError(`Your ${names} section could not be saved. ${errorMessage(firstError)}`);
    }
  };

  if (content.state.status === 'loading') {
    return (
      <>
        <PageHeader eyebrow="Loading site" title="Edit your site" />
        <LoadingCards count={3} label="Loading site content" />
      </>
    );
  }
  if (content.state.status === 'error') {
    return (
      <>
        <PageHeader title="Edit your site" />
        <ErrorState title="We couldn’t open this site" error={content.state.error} onRetry={content.reload} />
      </>
    );
  }

  const { site } = content.state.data;
  const saving = draft.saving.length > 0;

  return (
    <>
      <PageHeader
        eyebrow={site.name}
        title="Edit your site"
        actions={
          <>
            <Button icon={<GlobeRegular />} onClick={() => navigate(`/sites/${site.id}/publish`)}>
              Review &amp; publish
            </Button>
            <Button
              appearance="primary"
              icon={saving ? <Spinner size="tiny" /> : <SaveRegular />}
              disabled={!hasUnsaved || saving}
              onClick={() => void saveAll()}
            >
              {saving ? 'Saving…' : hasUnsaved ? `Save changes (${dirtyIds.length})` : 'All changes saved'}
            </Button>
          </>
        }
      />

      {saveError && (
        <MessageBar intent="error" layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>Changes are waiting to sync</MessageBarTitle>
            {saveError}
          </MessageBarBody>
          <MessageBarActions>
            <Button icon={<ArrowClockwiseRegular />} onClick={() => void saveAll()} disabled={saving}>
              Retry
            </Button>
          </MessageBarActions>
        </MessageBar>
      )}

      <TabList selectedValue={tab} onTabSelect={(_, d) => setTab(d.value as EditorTab)}>
        <Tab value="home" icon={<HomeRegular />}>
          Home page
        </Tab>
        <Tab value="pages" icon={<DocumentMultipleRegular />}>
          Pages
        </Tab>
        <Tab value="theme" icon={<ColorRegular />}>
          Theme
        </Tab>
      </TabList>

      {tab === 'home' &&
        (!home || homeSections.length === 0 ? (
          <EmptyState icon={<DocumentAddRegular />} title="This site has no home page content yet">
            Home page sections appear here once they are added to the site.
          </EmptyState>
        ) : (
          <div className={styles.split}>
            <section className={styles.column}>
              <SectionTitle icon={<EditRegular />} title="Page sections" hint={`${homeSections.length} sections`} />
              <div className={styles.sectionList} role="listbox" aria-label="Page sections">
                {homeSections.map((section) => (
                  <SectionRow
                    key={section.id}
                    section={section}
                    state={sectionState(draft, section.id)}
                    selected={section.id === selected?.id}
                    onSelect={() => setSelectedId(section.id)}
                  />
                ))}
              </div>
              {selected && (
                <Card className={styles.editorCard}>
                  <CardHeader
                    header={<Text weight="semibold">Edit {KIND_LABEL[selected.kind].toLowerCase()} section</Text>}
                    description={<Caption1 className={styles.meta}>{KIND_HINT[selected.kind]}</Caption1>}
                  />
                  <SectionEditor section={selected} onChange={(next) => setDraft((d) => editSection(d, next))} />
                </Card>
              )}
            </section>
            <Card className={styles.previewCard}>
              <SectionTitle
                icon={<EyeRegular />}
                title="Live preview"
                hint={<Badge appearance="outline" color={hasUnsaved ? 'warning' : 'informative'}>{hasUnsaved ? 'Unsaved draft' : 'Draft'}</Badge>}
              />
              <SitePreview
                name={site.name}
                theme={site.theme}
                sections={homeSections.filter((s) => s.visible).map((s) => normalizeSection(s))}
                pageTitles={pages.map((p) => p.title)}
              />
              <Caption1 className={styles.meta}>
                Theme: {themePresets[site.theme.preset].label} · Accent: {themeAccents[site.theme.accent].label} · Last saved:{' '}
                {formatShortDate(site.updatedAt)}
              </Caption1>
            </Card>
          </div>
        ))}

      {tab === 'pages' && (
        <PagesTab
          pages={pages}
          onCreate={async (title) => {
            const page = await api.createPage(site.id, { title });
            content.setData((data) => ({ ...data, pages: [...data.pages, page] }));
          }}
        />
      )}

      {tab === 'theme' && (
        <ThemeTab
          theme={site.theme}
          onSave={async (theme) => {
            const updated = await api.updateSite(site.id, { theme });
            content.setData((data) => ({ ...data, site: updated }));
          }}
        />
      )}
    </>
  );
}

const SAVE_BADGE: Record<SectionSaveState, { label: string; color: 'success' | 'warning' | 'informative' | 'danger' }> = {
  saved: { label: 'Saved', color: 'success' },
  unsaved: { label: 'Unsaved changes', color: 'warning' },
  saving: { label: 'Saving…', color: 'informative' },
  error: { label: 'Not saved', color: 'danger' },
};

function SectionRow({
  section,
  state,
  selected,
  onSelect,
}: {
  section: Section;
  state: SectionSaveState;
  selected: boolean;
  onSelect: () => void;
}) {
  const styles = useStyles();
  const badge = SAVE_BADGE[state];
  const summary =
    section.kind === 'services'
      ? (section.data.items ?? []).filter(Boolean).join(', ')
      : section.kind === 'contact'
        ? [section.data.address, section.data.phone].filter(Boolean).join(' · ')
        : KIND_HINT[section.kind];
  return (
    <Card
      className={mergeClasses(styles.sectionCard, selected && styles.selected, 'lift')}
      role="option"
      aria-selected={selected}
      onClick={onSelect}
      size="small"
      focusMode="off"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect()}
    >
      <CardHeader
        header={
          <Text weight="semibold">
            {KIND_LABEL[section.kind]} · {section.heading || 'Untitled'}
          </Text>
        }
        description={
          <Caption1 className={styles.sectionMeta}>
            {section.visible ? null : (
              <>
                <EyeOffRegular /> Hidden ·{' '}
              </>
            )}
            {summary}
          </Caption1>
        }
        action={
          <Badge appearance="tint" color={badge.color}>
            {badge.label}
          </Badge>
        }
      />
    </Card>
  );
}

function PagesTab({ pages, onCreate }: { pages: Page[]; onCreate: (title: string) => Promise<void> }) {
  const styles = useStyles();
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const extra = pages.filter((p) => !p.isHome);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Give the page a title, such as “Hours” or “FAQ”.');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await onCreate(title.trim());
      setTitle('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.column}>
      <Card className={styles.editorCard}>
        <SectionTitle icon={<DocumentMultipleRegular />} title="Site pages" hint={`${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`} />
        <Table aria-label="Site pages" size="small">
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Page</TableHeaderCell>
              <TableHeaderCell>Address</TableHeaderCell>
              <TableHeaderCell>Sections</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pages.map((page) => (
              <TableRow key={page.id}>
                <TableCell>
                  {page.isHome ? <HomeRegular /> : null} {page.title}
                </TableCell>
                <TableCell>/{page.isHome ? '' : page.path}</TableCell>
                <TableCell>{page.sections.length}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <form className={styles.addPage} onSubmit={submit} noValidate>
          <Field
            label="New page title"
            validationState={error ? 'error' : 'none'}
            validationMessage={error}
            style={{ flex: 1, minWidth: 220 }}
          >
            <Input value={title} onChange={(_, d) => setTitle(d.value)} placeholder="Hours & location" />
          </Field>
          <Button type="submit" appearance="primary" icon={busy ? <Spinner size="tiny" /> : <AddRegular />} disabled={busy}>
            Add a page
          </Button>
        </form>
      </Card>
      {extra.length === 0 && (
        <EmptyState icon={<DocumentAddRegular />} title="No additional pages yet">
          Add a page when your business needs more room for services, hours, or frequently asked questions.
        </EmptyState>
      )}
    </div>
  );
}

function ThemeTab({ theme, onSave }: { theme: SiteTheme; onSave: (theme: SiteTheme) => Promise<void> }) {
  const styles = useStyles();
  const [preset, setPreset] = useState<ThemePreset>(theme.preset);
  const [accent, setAccent] = useState<ThemeAccent>(theme.accent);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ intent: 'success' | 'error'; text: string }>();
  const changed = preset !== theme.preset || accent !== theme.accent;

  const save = async () => {
    setBusy(true);
    setStatus(undefined);
    try {
      await onSave({ preset, accent });
      setStatus({ intent: 'success', text: 'Theme saved to your draft.' });
    } catch (err) {
      setStatus({ intent: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.split}>
      <Card className={styles.editorCard}>
        <SectionTitle icon={<ColorRegular />} title="Theme" />
        {status && (
          <MessageBar intent={status.intent}>
            <MessageBarBody>{status.text}</MessageBarBody>
          </MessageBar>
        )}
        <div className={styles.themeGrid}>
          <Field label="Color scheme">
            <RadioGroup value={preset} onChange={(_, d) => setPreset(d.value as ThemePreset)}>
              {(Object.keys(themePresets) as ThemePreset[]).map((key) => (
                <Radio
                  key={key}
                  value={key}
                  label={
                    <>
                      <span className={styles.swatch} style={{ background: themePresets[key].band }} />
                      {themePresets[key].label}
                    </>
                  }
                />
              ))}
            </RadioGroup>
          </Field>
          <Field label="Accent">
            <RadioGroup value={accent} onChange={(_, d) => setAccent(d.value as ThemeAccent)}>
              {(Object.keys(themeAccents) as ThemeAccent[]).map((key) => (
                <Radio
                  key={key}
                  value={key}
                  label={
                    <>
                      <span className={styles.swatch} style={{ background: themeAccents[key].color }} />
                      {themeAccents[key].label}
                    </>
                  }
                />
              ))}
            </RadioGroup>
          </Field>
        </div>
        <div>
          <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <SaveRegular />} disabled={!changed || busy} onClick={() => void save()}>
            Save theme
          </Button>
        </div>
      </Card>
      <Card className={styles.previewCard}>
        <SectionTitle icon={<EyeRegular />} title="Theme preview" />
        <SitePreview
          name="Your business"
          theme={{ preset, accent }}
          sections={[
            { kind: 'hero', heading: 'A welcoming headline', body: 'This is how your colors will look to visitors.', data: {} },
            { kind: 'services', heading: 'What you offer', body: '', data: { items: ['First service', 'Second service'] } },
          ]}
        />
      </Card>
    </div>
  );
}
