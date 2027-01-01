/**
 * The text format the model answers in: a short reply plus file blocks. Plain text rather than
 * JSON tool calls keeps code unescaped and costs almost no CPU to stream.
 */
import type { SiteFiles } from '../types.ts';

export type FileOperation =
  | { kind: 'write'; path: string; content: string }
  | { kind: 'edit'; path: string; find: string; replace: string }
  | { kind: 'delete'; path: string };

export interface ParsedReply {
  reply: string;
  operations: FileOperation[];
  /** True when a block was cut off or malformed. */
  malformed: boolean;
}

export const MAX_FILES = 12;
export const MAX_TOTAL_BYTES = 500_000;
export const PATH_PATTERN = /^[a-z0-9][a-z0-9-]{0,60}\.(html|css|js)$/;

const BLOCK = new RegExp(
  '<bf-file path="([^"]*)">\\n?([\\s\\S]*?)</bf-file>' +
    '|<bf-edit path="([^"]*)">\\s*<bf-find>\\n?([\\s\\S]*?)\\n?</bf-find>\\s*' +
    '<bf-replace>\\n?([\\s\\S]*?)\\n?</bf-replace>\\s*</bf-edit>' +
    '|<bf-delete path="([^"]*)"\\s*/>',
  'g',
);

export function parseReply(text: string): ParsedReply {
  const operations: FileOperation[] = [];
  const rest = text.replace(BLOCK, (_all, file, content, edit, find, replace, remove) => {
    if (file !== undefined) operations.push({ kind: 'write', path: file, content });
    else if (edit !== undefined) operations.push({ kind: 'edit', path: edit, find, replace });
    else operations.push({ kind: 'delete', path: remove });
    return '\n';
  });
  const broken = rest.search(/<\/?bf-/);
  return {
    reply: (broken < 0 ? rest : rest.slice(0, broken)).replace(/\n{3,}/g, '\n\n').trim(),
    operations,
    malformed: broken >= 0,
  };
}

/** Applies the operations to a copy of the files. Problems are phrased for the model to act on. */
export function applyOperations(
  current: SiteFiles,
  operations: FileOperation[],
): { files: SiteFiles; problems: string[] } {
  const files: SiteFiles = { ...current };
  const problems: string[] = [];
  for (const op of operations) {
    if (!PATH_PATTERN.test(op.path)) {
      problems.push(`"${op.path}" is not an allowed file name.`);
    } else if (op.kind === 'write') {
      files[op.path] = op.content;
    } else if (op.kind === 'delete') {
      delete files[op.path];
    } else {
      const parts = op.find === '' ? [] : (files[op.path] ?? '').split(op.find);
      if (parts.length === 2) files[op.path] = parts.join(op.replace);
      else {
        problems.push(
          `An edit to "${op.path}" could not be applied: its find text matched ` +
            `${Math.max(parts.length - 1, 0)} times instead of once.`,
        );
      }
    }
  }
  if (!files['index.html']?.trim()) problems.push('The site has no index.html.');
  if (Object.keys(files).length > MAX_FILES) problems.push(`Use at most ${MAX_FILES} files.`);
  const bytes = Object.values(files).reduce((sum, file) => sum + file.length, 0);
  if (bytes > MAX_TOTAL_BYTES) problems.push('The files are too large in total.');
  return { files, problems };
}

/** Reports each file as the model starts on it, scanning only newly streamed text. */
export function createProgressScanner(onFile: (path: string, isNew: boolean) => void) {
  let tail = '';
  return (delta: string) => {
    tail += delta;
    const tag = /<bf-(file|edit) path="([^"]*)">/g;
    let end = 0;
    for (let match = tag.exec(tail); match; match = tag.exec(tail)) {
      onFile(match[2], match[1] === 'file');
      end = tag.lastIndex;
    }
    tail = tail.slice(Math.max(end, tail.length - 120));
  };
}
