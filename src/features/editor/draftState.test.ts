import { describe, expect, it } from 'vitest';
import { applyDraft, editSection, emptyDraft, finishSaving, mergeSaved, sectionState, startSaving } from './draftState';
import { normalizeSection, headingValidation } from './SectionEditor';
import type { Page, Section } from '../../types/domain';

const contact: Section = {
  id: 'c1',
  pageId: 'p1',
  kind: 'contact',
  heading: 'Stop by the workshop',
  body: '',
  position: 2,
  visible: true,
  data: { address: '18 Northline Ave, Portland, OR', phone: '(503) 555-0148' },
};
const pages: Page[] = [{ id: 'p1', siteId: 's', title: 'Home', path: 'home', position: 0, isHome: true, sections: [contact] }];

describe('draft state', () => {
  it('tracks unsaved → saving → saved', () => {
    const edited = { ...contact, heading: 'Visit the workshop' };
    let state = editSection(emptyDraft, edited);
    expect(sectionState(state, 'c1')).toBe('unsaved');
    expect(applyDraft(pages, state)[0].sections[0].heading).toBe('Visit the workshop');

    state = startSaving(state, ['c1']);
    expect(sectionState(state, 'c1')).toBe('saving');

    state = finishSaving(state, [edited], []);
    expect(sectionState(state, 'c1')).toBe('saved');
    expect(state.edits).toEqual({});
  });

  it('keeps an edit made while the save was in flight', () => {
    const first = { ...contact, heading: 'First' };
    const second = { ...contact, heading: 'Second' };
    let state = startSaving(editSection(emptyDraft, first), ['c1']);
    state = editSection(state, second);
    state = finishSaving(state, [first], []);
    expect(sectionState(state, 'c1')).toBe('unsaved');
    expect(state.edits.c1.heading).toBe('Second');
  });

  it('marks failed saves and clears the failure on the next edit', () => {
    const edited = { ...contact, heading: 'X' };
    let state = finishSaving(startSaving(editSection(emptyDraft, edited), ['c1']), [edited], ['c1']);
    expect(sectionState(state, 'c1')).toBe('error');
    expect(state.edits.c1).toBe(edited);
    state = editSection(state, { ...edited, heading: 'Y' });
    expect(sectionState(state, 'c1')).toBe('unsaved');
  });

  it('merges saved sections into server pages', () => {
    const saved = { ...contact, heading: 'Saved heading' };
    expect(mergeSaved(pages, [saved])[0].sections[0].heading).toBe('Saved heading');
  });
});

describe('section helpers', () => {
  it('normalizes service items', () => {
    const services: Section = { ...contact, kind: 'services', data: { items: [' Tune-up ', '', 'Flat repair'] } };
    expect(normalizeSection(services).data.items).toEqual(['Tune-up', 'Flat repair']);
  });

  it('validates headings', () => {
    expect(headingValidation('').state).toBe('error');
    expect(headingValidation('x'.repeat(61)).state).toBe('warning');
    expect(headingValidation('Ride farther').state).toBe('none');
  });
});
