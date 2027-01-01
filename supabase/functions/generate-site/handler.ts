import { type AuthVerifier, requireUser } from '../_shared/auth.ts';
import {
  ConflictError,
  ForbiddenError,
  NoCreditsError,
  NotFoundError,
  RateLimitedError,
  UnavailableError,
} from '../_shared/errors.ts';
import { consoleJsonLogger, type Logger, withHttp } from '../_shared/http.ts';
import type { BuilderRepository, SiteRepository } from '../_shared/repository.ts';
import type { SiteModel } from '../_shared/sitegen/model.ts';
import { buildUserPrompt, SYSTEM_PROMPT } from '../_shared/sitegen/prompt.ts';
import { applyOperations, createProgressScanner, parseReply } from '../_shared/sitegen/protocol.ts';
import type { ChatMessage, SiteFiles } from '../_shared/types.ts';
import { generateRequestSchema, parseJsonBody } from '../_shared/validation.ts';

export interface GenerateSiteDeps {
  repository: Pick<SiteRepository, 'getSite'> & BuilderRepository;
  auth: AuthVerifier;
  /** Null until an API key is configured. */
  model: SiteModel | null;
  allowedOrigin: string;
  /** Must end comfortably before the platform stops the function. */
  deadlineMs: number;
  logger?: Logger;
  /** Keeps the work alive if the browser disconnects. */
  runInBackground?: (work: Promise<void>) => void;
  /** Runs once a request has ended, whether or not it worked. Must not throw. */
  afterwards?: (siteId: string) => Promise<void>;
}

/** A failure whose message is written for the person chatting. */
class GenerationFailure extends Error {}

const TOO_LONG = 'That took too long, so I stopped and left your site as it was. ' +
  'Try asking for a smaller change, or one page at a time.';

/**
 * POST { siteId, message } — answers with server-sent events: `progress` { label } while working,
 * then `done` {} or `failed` { message }. The outcome is also stored in the chat.
 */
export function createHandler(deps: GenerateSiteDeps): (req: Request) => Promise<Response> {
  const logger = deps.logger ?? consoleJsonLogger;

  return withHttp(
    { methods: ['POST'], allowedOrigin: deps.allowedOrigin, logger: deps.logger },
    async (req) => {
      const user = await requireUser(req, deps.auth);
      const { siteId, message } = await parseJsonBody(req, generateRequestSchema);

      const site = await deps.repository.getSite(siteId);
      if (!site) throw new NotFoundError('Site not found.');
      if (site.owner_id !== user.id) {
        throw new ForbiddenError('You do not have access to this site.');
      }
      const model = deps.model;
      if (!model) throw new UnavailableError('The AI builder isn’t set up yet.');

      const history = await deps.repository.getRecentMessages(siteId);
      const started = await deps.repository.startGeneration({
        ownerId: user.id,
        siteId,
        message,
      });
      if (started.status === 'busy') {
        throw new ConflictError('PageZuri is still working on your last message.');
      }
      if (started.status === 'no_credits') {
        throw new NoCreditsError('You’ve used all your credits. Upgrade to keep building.');
      }
      if (started.status === 'too_many_failures') {
        throw new RateLimitedError('Too many requests didn’t work out today. Try again tomorrow.');
      }
      if (started.status === 'free_limit') {
        throw new RateLimitedError(
          'Free building is full for today. Try again tomorrow, or upgrade to keep going now.',
        );
      }

      const generationId = started.id;

      const encoder = new TextEncoder();
      let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
      const write = (text: string) => {
        try {
          controller?.enqueue(encoder.encode(text));
        } catch {
          controller = undefined; // The browser left; keep working and store the result.
        }
      };
      const send = (event: string, data: unknown) =>
        write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const body = new ReadableStream<Uint8Array>({
        start: (c) => {
          controller = c;
        },
        cancel: () => {
          controller = undefined;
        },
      });

      const work = async () => {
        const heartbeat = setInterval(() => write(': working\n\n'), 10_000);
        const usage = { inputTokens: 0, outputTokens: 0 };
        try {
          send('progress', { label: 'Thinking about your site' });
          // Read after the request is reserved, because a GitHub sync may have just added a version.
          const versionId = (await deps.repository.getSite(siteId))?.current_version_id;
          const files = versionId ? await deps.repository.getVersionFiles(versionId) : {};
          const result = await generate(model, {
            siteName: site.name,
            files,
            history,
            message,
            deadlineMs: deps.deadlineMs,
            usage,
            onProgress: (label) => send('progress', { label }),
          });
          await deps.repository.finishGeneration({
            id: generationId,
            succeeded: true,
            message: result.reply,
            summary: message.slice(0, 120),
            files: result.files,
            ...usage,
          });
          send('done', {});
        } catch (err) {
          const text = err instanceof GenerationFailure
            ? err.message
            : 'Something went wrong on our side, so your site wasn’t changed. Please try again.';
          logger({
            level: err instanceof GenerationFailure ? 'warn' : 'error',
            msg: 'generation failed',
            generationId,
            error: err instanceof Error ? { name: err.name, message: err.message } : String(err),
          });
          try {
            await deps.repository.finishGeneration({
              id: generationId,
              succeeded: false,
              message: text,
              summary: '',
              files: null,
              ...usage,
            });
          } catch {
            // The row is marked failed by the next start_generation.
          }
          send('failed', { message: text });
        } finally {
          clearInterval(heartbeat);
          try {
            controller?.close();
          } catch { /* already closed */ }
        }
        await deps.afterwards?.(siteId);
      };
      const running = work();
      deps.runInBackground?.(running);

      return new Response(body, {
        headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
      });
    },
  );
}

async function generate(model: SiteModel, input: {
  siteName: string;
  files: SiteFiles;
  history: ChatMessage[];
  message: string;
  deadlineMs: number;
  usage: { inputTokens: number; outputTokens: number };
  onProgress: (label: string) => void;
}): Promise<{ reply: string; files: SiteFiles | null }> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), input.deadlineMs);
  const startedAt = Date.now();
  let problems: string[] | undefined;
  try {
    for (let attempt = 1;; attempt++) {
      const before = { ...input.usage };
      const result = await model.generate({
        system: SYSTEM_PROMPT,
        prompt: buildUserPrompt({ ...input, problems }),
        signal: abort.signal,
        onText: createProgressScanner((path, isNew) =>
          input.onProgress(describeFile(path, isNew && !(path in input.files)))
        ),
        onUsage: (usage) => {
          input.usage.inputTokens = before.inputTokens + usage.inputTokens;
          input.usage.outputTokens = before.outputTokens + usage.outputTokens;
        },
      });
      if (abort.signal.aborted) throw new GenerationFailure(TOO_LONG);
      if (result.stopReason === 'refusal') {
        throw new GenerationFailure(
          'I can’t help with that request. Try describing something different.',
        );
      }
      if (result.stopReason === 'max_tokens') throw new GenerationFailure(TOO_LONG);

      const parsed = parseReply(result.text);
      if (parsed.operations.length === 0 && !parsed.malformed && parsed.reply) {
        return { reply: parsed.reply, files: null };
      }
      const applied = applyOperations(input.files, parsed.operations);
      if (parsed.malformed) applied.problems.push('A file block was not closed properly.');
      if (applied.problems.length === 0) {
        return { reply: parsed.reply || 'Done. Take a look at the preview.', files: applied.files };
      }
      // Retry once, and only if the second attempt can still finish in time.
      if (attempt === 2 || Date.now() - startedAt > input.deadlineMs / 2) {
        throw new GenerationFailure(
          'I couldn’t make that change cleanly, so I left your site as it was. ' +
            'Try describing it in a different way.',
        );
      }
      problems = applied.problems;
      input.onProgress('Fixing a problem');
    }
  } catch (err) {
    if (abort.signal.aborted) throw new GenerationFailure(TOO_LONG);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function describeFile(path: string, isNew: boolean): string {
  if (path.endsWith('.css')) return isNew ? 'Designing the look' : 'Updating the design';
  if (path.endsWith('.js')) return 'Adding interactions';
  const name = path === 'index.html' ? 'home' : path.replace(/\.html$/, '').replaceAll('-', ' ');
  return `${isNew ? 'Writing' : 'Updating'} the ${name} page`;
}
