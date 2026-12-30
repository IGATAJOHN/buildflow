import { assertEquals, assertStringIncludes } from '@std/assert';
import { applyOperations, createProgressScanner, parseReply } from './protocol.ts';

Deno.test('protocol: separates the reply from file blocks', () => {
  const parsed = parseReply(
    'Here is your bakery site.\n\n<bf-file path="index.html">\n<h1>$& Hi</h1>\n</bf-file>\n' +
      '<bf-edit path="style.css">\n<bf-find>\nred\n</bf-find>\n<bf-replace>\nblue\n</bf-replace>\n</bf-edit>\n' +
      '<bf-delete path="old.html"/>',
  );
  assertEquals(parsed, {
    reply: 'Here is your bakery site.',
    malformed: false,
    operations: [
      { kind: 'write', path: 'index.html', content: '<h1>$& Hi</h1>\n' },
      { kind: 'edit', path: 'style.css', find: 'red', replace: 'blue' },
      { kind: 'delete', path: 'old.html' },
    ],
  });
});

Deno.test('protocol: flags a block that was cut off and hides it from the reply', () => {
  const parsed = parseReply('Working on it.\n<bf-file path="index.html">\n<h1>');
  assertEquals(parsed.malformed, true);
  assertEquals(parsed.reply, 'Working on it.');
});

Deno.test('protocol: applies writes, edits and deletes without touching the original', () => {
  const current = { 'index.html': 'a red door', 'old.html': 'x' };
  const { files, problems } = applyOperations(current, [
    { kind: 'edit', path: 'index.html', find: 'red', replace: '$1 blue' },
    { kind: 'write', path: 'about.html', content: 'about' },
    { kind: 'delete', path: 'old.html' },
  ]);
  assertEquals(problems, []);
  assertEquals(files, { 'index.html': 'a $1 blue door', 'about.html': 'about' });
  assertEquals(current['index.html'], 'a red door');
});

Deno.test('protocol: reports ambiguous edits, bad names, missing home page and size', () => {
  const problemsFor = (
    files: Record<string, string>,
    ...ops: Parameters<typeof applyOperations>[1]
  ) => applyOperations(files, ops).problems.join(' ');
  const site = { 'index.html': 'one one' };
  assertStringIncludes(
    problemsFor(site, { kind: 'edit', path: 'index.html', find: 'one', replace: '' }),
    'matched 2 times',
  );
  assertStringIncludes(
    problemsFor(site, { kind: 'edit', path: 'nope.html', find: 'one', replace: '' }),
    'matched 0 times',
  );
  for (const path of ['../x.html', 'a/b.html', 'x.php', '__proto__']) {
    assertStringIncludes(problemsFor(site, { kind: 'write', path, content: '' }), 'not an allowed');
  }
  assertStringIncludes(
    problemsFor({}, { kind: 'write', path: 'a.css', content: '' }),
    'index.html',
  );
  assertStringIncludes(
    problemsFor(site, { kind: 'write', path: 'a.css', content: 'x'.repeat(500_001) }),
    'too large',
  );
});

Deno.test('protocol: progress reports each file once, even when tags are split', () => {
  const seen: string[] = [];
  const scan = createProgressScanner((path, isNew) => seen.push(`${path}:${isNew}`));
  const text = 'Hi <bf-file path="index.html">body</bf-file><bf-edit path="style.css">x</bf-edit>';
  for (const char of text) scan(char);
  assertEquals(seen, ['index.html:true', 'style.css:false']);
});
