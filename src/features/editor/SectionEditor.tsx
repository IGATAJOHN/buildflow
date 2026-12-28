import { Field, Input, Switch, Textarea, makeStyles, tokens } from '@fluentui/react-components';
import { CallRegular, LocationRegular, MailRegular } from '@fluentui/react-icons';
import type { Section } from '../../types/domain';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  row: { display: 'grid', gap: tokens.spacingHorizontalM, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' },
});

export const HEADING_SOFT_LIMIT = 60;

export function headingValidation(heading: string): { state: 'error' | 'warning' | 'none'; message?: string } {
  if (heading.trim().length === 0) return { state: 'error', message: 'Add a heading so visitors know what this section is about.' };
  if (heading.length > HEADING_SOFT_LIMIT) {
    return { state: 'warning', message: `Headings over ${HEADING_SOFT_LIMIT} characters may wrap awkwardly on phones.` };
  }
  return { state: 'none' };
}

/** Drops blank service lines and trims text before preview or save. */
export function normalizeSection(section: Section): Section {
  if (section.kind !== 'services') return section;
  const items = (section.data.items ?? []).map((item) => item.trim()).filter(Boolean);
  return { ...section, data: { ...section.data, items } };
}

export function SectionEditor({ section, onChange }: { section: Section; onChange: (next: Section) => void }) {
  const styles = useStyles();
  const heading = headingValidation(section.heading);
  const set = (patch: Partial<Section>) => onChange({ ...section, ...patch });
  const setData = (patch: Section['data']) => set({ data: { ...section.data, ...patch } });

  return (
    <div className={styles.form}>
      <Field label="Heading" required validationState={heading.state} validationMessage={heading.message}>
        <Input value={section.heading} onChange={(_, d) => set({ heading: d.value })} />
      </Field>
      <Field label="Text" hint="A sentence or two works best.">
        <Textarea value={section.body} resize="vertical" rows={3} onChange={(_, d) => set({ body: d.value })} />
      </Field>

      {section.kind === 'services' && (
        <Field label="Services" hint="One service per line.">
          <Textarea
            rows={4}
            resize="vertical"
            value={(section.data.items ?? []).join('\n')}
            onChange={(_, d) => setData({ items: d.value.split('\n') })}
          />
        </Field>
      )}

      {section.kind === 'contact' && (
        <>
          <Field label="Address">
            <Input contentBefore={<LocationRegular />} value={section.data.address ?? ''} onChange={(_, d) => setData({ address: d.value })} />
          </Field>
          <div className={styles.row}>
            <Field label="Phone">
              <Input contentBefore={<CallRegular />} type="tel" value={section.data.phone ?? ''} onChange={(_, d) => setData({ phone: d.value })} />
            </Field>
            <Field label="Email (optional)">
              <Input contentBefore={<MailRegular />} type="email" value={section.data.email ?? ''} onChange={(_, d) => setData({ email: d.value })} />
            </Field>
          </div>
        </>
      )}

      <Switch
        checked={section.visible}
        label={section.visible ? 'Shown on the site' : 'Hidden from visitors'}
        onChange={(_, d) => set({ visible: d.checked })}
      />
    </div>
  );
}
