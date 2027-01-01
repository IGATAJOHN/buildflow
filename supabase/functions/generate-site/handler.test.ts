import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import type { BuilderRepository, StartedGeneration } from '../_shared/repository.ts';
import type { SiteModel } from '../_shared/sitegen/model.ts';
import {
  captureLogs,
  FakeAuthVerifier,
  InMemorySiteRepository,
  makeSite,
  OTHER_USER_ID,
  OWNER_ID,
  SITE_ID,
} from '../_shared/test_utils.ts';
import { createHandler } from './handler.ts';

const HOME = 'Built it.\n<bf-file path="index.html">\n<h1>Bakery</h1>\n</bf-file>';
type Finished = Parameters<BuilderRepository['finishGeneration']>[0];
type Answer = string | { text: string; stopReason: string } | Error | 'hang';

function setup(answers: Answer[], options: {
  started?: StartedGeneration;
  files?: Record<string, string>;
  noModel?: boolean;
  deadlineMs?: number;
} = {}) {
  const finished: Finished[] = [];
  const started: string[] = [];
  const prompts: string[] = [];
  const background: Promise<void>[] = [];
  const synced: string[] = [];
  const base = new InMemorySiteRepository([
    makeSite({ current_version_id: options.files ? 'v1' : null }),
  ]);
  if (options.files) base.versions.set('v1', options.files);
  const repository = Object.assign(base, {
    getRecentMessages: () => Promise.resolve([{ role: 'user' as const, content: 'earlier' }]),
    startGeneration: (input: { message: string }) => {
      started.push(input.message);
      return Promise.resolve(options.started ?? { status: 'ok' as const, id: 'g1' });
    },
    finishGeneration: (input: Finished) => {
      finished.push(input);
      return Promise.resolve();
    },
  });
  const model: SiteModel = {
    generate({ prompt, signal, onText, onUsage }) {
      prompts.push(prompt);
      const answer = answers.shift()!;
      onUsage({ inputTokens: 100, outputTokens: 50 });
      if (answer === 'hang') {
        return new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(new Error('aborted')))
        );
      }
      if (answer instanceof Error) return Promise.reject(answer);
      const { text, stopReason } = typeof answer === 'string'
        ? { text: answer, stopReason: 'end_turn' }
        : answer;
      onText(text);
      return Promise.resolve({ text, stopReason, inputTokens: 100, outputTokens: 50 });
    },
  };
  const logs = captureLogs();
  const handler = createHandler({
    repository,
    auth: new FakeAuthVerifier({
      'owner-token': { id: OWNER_ID },
      'other-token': { id: OTHER_USER_ID },
    }),
    model: options.noModel ? null : model,
    allowedOrigin: '*',
    deadlineMs: options.deadlineMs ?? 5000,
    logger: logs.logger,
    runInBackground: (work) => background.push(work),
    afterwards: (siteId) => {
      synced.push(`${siteId} after ${finished.length}`);
      return Promise.resolve();
    },
  });
  return { synced, repository, handler, finished, started, prompts, background, logs };
}

const post = (token = 'owner-token', message = 'Build a bakery site') =>
  new Request('http://localhost/functions/v1/generate-site', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ siteId: SITE_ID, message }),
  });

Deno.test('generate-site: streams progress and stores the new files', async () => {
  const { handler, finished } = setup([HOME]);
  const res = await handler(post());
  assertEquals(res.headers.get('Content-Type'), 'text/event-stream');
  assertEquals(res.headers.get('Access-Control-Allow-Origin'), '*');
  const body = await res.text();
  assertStringIncludes(body, 'Writing the home page');
  assert(body.endsWith('event: done\ndata: {}\n\n'));
  assertEquals(finished, [{
    id: 'g1',
    succeeded: true,
    message: 'Built it.',
    summary: 'Build a bakery site',
    files: { 'index.html': '<h1>Bakery</h1>\n' },
    inputTokens: 100,
    outputTokens: 50,
  }]);
});

Deno.test('generate-site: edits the current version and answers questions without changing it', async () => {
  const files = { 'index.html': '<h1>Old</h1>' };
  const edit = setup([
    'Done.<bf-edit path="index.html"><bf-find>Old</bf-find><bf-replace>New</bf-replace></bf-edit>',
  ], { files });
  await (await edit.handler(post())).text();
  assertStringIncludes(edit.prompts[0], '<h1>Old</h1>');
  assertStringIncludes(edit.prompts[0], 'Person: earlier');
  assertEquals(edit.finished[0].files, { 'index.html': '<h1>New</h1>' });

  const question = setup(['Yes, you can.'], { files });
  await (await question.handler(post())).text();
  assertEquals(question.finished[0].files, null);
  assertEquals(question.finished[0].message, 'Yes, you can.');
});

Deno.test('generate-site: retries once when an edit does not apply', async () => {
  const bad =
    'x<bf-edit path="index.html"><bf-find>nope</bf-find><bf-replace>y</bf-replace></bf-edit>';
  const files = { 'index.html': 'hello' };
  const recovered = setup([bad, HOME], { files });
  await (await recovered.handler(post())).text();
  assertStringIncludes(recovered.prompts[1], 'matched 0 times');
  assertEquals(recovered.finished[0].succeeded, true);
  assertEquals(recovered.finished[0].outputTokens, 100);

  const stuck = setup([bad, bad], { files });
  assertStringIncludes(await (await stuck.handler(post())).text(), 'event: failed');
  assertEquals(stuck.finished[0].succeeded, false);
  assertEquals(stuck.finished[0].files, null);
});

Deno.test('generate-site: refusals, cut-off answers and timeouts fail with usage recorded', async () => {
  const cases: [Answer, string][] = [
    [{ text: '', stopReason: 'refusal' }, 'can’t help'],
    [{ text: HOME, stopReason: 'max_tokens' }, 'too long'],
    ['hang', 'too long'],
  ];
  for (const [answer, expected] of cases) {
    const { handler, finished } = setup([answer], { deadlineMs: 50 });
    assertStringIncludes(await (await handler(post())).text(), expected);
    assertEquals(finished[0].succeeded, false);
    assertEquals(finished[0].outputTokens, 50);
  }
});

Deno.test('generate-site: provider errors are logged but not shown', async () => {
  const { handler, finished, logs } = setup([new Error('secret billing detail')]);
  const body = await (await handler(post())).text();
  assertStringIncludes(body, 'Something went wrong on our side');
  assert(!body.includes('secret'));
  assert(!finished[0].message.includes('secret'));
  assert(JSON.stringify(logs.entries).includes('secret billing detail'));
});

Deno.test('generate-site: keeps working when the browser disconnects', async () => {
  const { handler, finished, background } = setup([HOME]);
  const res = await handler(post());
  await res.body!.cancel();
  await Promise.all(background);
  assertEquals(finished[0].succeeded, true);
});

Deno.test('generate-site: rejects before spending anything', async () => {
  const cases: [Parameters<typeof setup>[1], Request, number, string][] = [
    [{}, post('bad'), 401, 'UNAUTHORIZED'],
    [{}, post('other-token'), 403, 'FORBIDDEN'],
    [{}, post('owner-token', '   '), 422, 'VALIDATION_FAILED'],
    [{}, post('owner-token', 'x'.repeat(4001)), 422, 'VALIDATION_FAILED'],
    [{ noModel: true }, post(), 503, 'UNAVAILABLE'],
    [{ started: { status: 'busy' } }, post(), 409, 'CONFLICT'],
    [{ started: { status: 'no_credits' } }, post(), 402, 'NO_CREDITS'],
    [{ started: { status: 'too_many_failures' } }, post(), 429, 'RATE_LIMITED'],
    [{ started: { status: 'free_limit' } }, post(), 429, 'RATE_LIMITED'],
  ];
  for (const [options, req, status, code] of cases) {
    const { handler, prompts, finished } = setup([HOME], options);
    const res = await handler(req);
    assertEquals(res.status, status);
    assertEquals((await res.json()).error.code, code);
    assertEquals(prompts.length + finished.length, 0);
  }
});

Deno.test('generate-site: syncs with GitHub after the result is stored, even when it failed', async () => {
  for (const answer of [HOME, new Error('boom')]) {
    const { handler, synced, background } = setup([answer]);
    await (await handler(post())).text();
    await Promise.all(background);
    assertEquals(synced, [`${SITE_ID} after 1`]);
  }
});

Deno.test('generate-site: builds on a version that arrived just before it started', async () => {
  const { handler, repository, prompts } = setup([HOME], { files: { 'index.html': 'old' } });
  const start = repository.startGeneration;
  repository.startGeneration = (input) => {
    repository.versions.set('v1', { 'index.html': 'pushed from GitHub' });
    return start(input);
  };
  await (await handler(post())).text();
  assertStringIncludes(prompts[0], 'pushed from GitHub');
});
