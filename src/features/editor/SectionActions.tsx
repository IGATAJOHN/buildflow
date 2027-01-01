import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, makeStyles, tokens } from '@fluentui/react-components';
import { AddRegular, ArrowDownRegular, ArrowUpRegular, DeleteRegular } from '@fluentui/react-icons';
import type { Section, SectionKind } from '../../types/domain';
import { KIND_HINT, KIND_LABEL, SECTION_KINDS, movedOrder } from './sectionKinds';

const useStyles = makeStyles({
  actions: { display: 'flex', gap: tokens.spacingHorizontalXS },
});

export function AddSectionMenu({
  sections,
  disabled,
  onAdd,
}: {
  sections: Section[];
  disabled: boolean;
  onAdd: (kind: SectionKind) => void;
}) {
  const hasHero = sections.some((s) => s.kind === 'hero');
  return (
    <Menu>
      <MenuTrigger disableButtonEnhancement>
        <Button icon={<AddRegular />} disabled={disabled}>
          Add a section
        </Button>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {SECTION_KINDS.map((kind) => (
            <MenuItem
              key={kind}
              disabled={kind === 'hero' && hasHero}
              secondaryContent={kind === 'hero' && hasHero ? 'Already on this page' : KIND_HINT[kind]}
              onClick={() => onAdd(kind)}
            >
              {KIND_LABEL[kind]}
            </MenuItem>
          ))}
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}

export function SectionActions({
  section,
  sections,
  disabled,
  onReorder,
  onDelete,
}: {
  section: Section;
  sections: Section[];
  disabled: boolean;
  onReorder: (ids: string[]) => void;
  onDelete: () => void;
}) {
  const styles = useStyles();
  const up = movedOrder(sections, section.id, -1);
  const down = movedOrder(sections, section.id, 1);
  return (
    <div className={styles.actions}>
      <Button
        appearance="subtle"
        icon={<ArrowUpRegular />}
        aria-label="Move section up"
        title="Move section up"
        disabled={disabled || !up}
        onClick={() => up && onReorder(up)}
      />
      <Button
        appearance="subtle"
        icon={<ArrowDownRegular />}
        aria-label="Move section down"
        title="Move section down"
        disabled={disabled || !down}
        onClick={() => down && onReorder(down)}
      />
      <Button
        appearance="subtle"
        icon={<DeleteRegular />}
        aria-label="Delete section"
        title="Delete section"
        disabled={disabled}
        onClick={onDelete}
      />
    </div>
  );
}
