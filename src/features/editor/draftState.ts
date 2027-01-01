import type { Page, Section } from '../../types/domain';

export type SectionSaveState = 'saved' | 'unsaved' | 'saving' | 'error';

/** Local edits that have not been saved yet, keyed by section id. */
export interface DraftState {
  edits: Record<string, Section>;
  saving: string[];
  failed: string[];
}

export const emptyDraft: DraftState = { edits: {}, saving: [], failed: [] };

export function editSection(state: DraftState, section: Section): DraftState {
  return { ...state, edits: { ...state.edits, [section.id]: section }, failed: state.failed.filter((id) => id !== section.id) };
}

/** Drops local edits for a section that was deleted. */
export function discardSection(state: DraftState, id: string): DraftState {
  const edits = { ...state.edits };
  delete edits[id];
  return { ...state, edits, failed: state.failed.filter((failedId) => failedId !== id) };
}

export function startSaving(state: DraftState, ids: string[]): DraftState {
  return { ...state, saving: ids, failed: state.failed.filter((id) => !ids.includes(id)) };
}

/**
 * Clears the edits that were saved. `sent` holds the exact edit objects that were submitted, so an
 * edit made while the save was in flight (a different object) stays unsaved.
 */
export function finishSaving(state: DraftState, sent: Section[], failedIds: string[]): DraftState {
  const edits = { ...state.edits };
  for (const section of sent) {
    if (!failedIds.includes(section.id) && edits[section.id] === section) delete edits[section.id];
  }
  return { edits, saving: [], failed: failedIds };
}

export function sectionState(state: DraftState, id: string): SectionSaveState {
  if (state.saving.includes(id)) return 'saving';
  if (state.failed.includes(id)) return 'error';
  if (state.edits[id]) return 'unsaved';
  return 'saved';
}

/** Server pages with local edits applied. */
export function applyDraft(pages: Page[], state: DraftState): Page[] {
  return pages.map((page) => ({
    ...page,
    sections: page.sections.map((section) => state.edits[section.id] ?? section),
  }));
}

/** Writes saved sections back into the server copy. */
export function mergeSaved(pages: Page[], saved: Section[]): Page[] {
  const byId = new Map(saved.map((s) => [s.id, s]));
  return pages.map((page) => ({ ...page, sections: page.sections.map((s) => byId.get(s.id) ?? s) }));
}
