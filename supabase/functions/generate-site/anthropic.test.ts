import { assertEquals } from '@std/assert';
import { createAnthropicModel } from './anthropic.ts';

Deno.test('anthropic: sends a streaming request and collects text, stop reason and usage', async () => {
  const events = [
    {
      type: 'message_start',
      message: {
        id: 'm',
        type: 'message',
        role: 'assistant',
        content: [],
        model: 'claude-opus-5-6',
        stop_reason: null,
        usage: { input_tokens: 10, cache_read_input_tokens: 900, output_tokens: 1 },
      },
    },
    { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Hel' } },
    { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'lo' } },
    { type: 'content_block_stop', index: 1 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 42 } },
    { type: 'message_stop' },
  ];
  let sent: Record<string, unknown> = {};
  let beta: string | null = null;
  const model = createAnthropicModel('test-key', (_url, init) => {
    sent = JSON.parse(String(init?.body));
    beta = new Headers(init?.headers).get('anthropic-beta');
    return Promise.resolve(
      new Response(
        events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''),
        { headers: { 'content-type': 'text/event-stream' } },
      ),
    );
  });
  const deltas: string[] = [];
  const result = await model.generate({
    system: 'S',
    prompt: 'P',
    signal: new AbortController().signal,
    onText: (d) => deltas.push(d),
    onUsage: () => {},
  });
  assertEquals(result, {
    text: 'Hello',
    stopReason: 'end_turn',
    inputTokens: 910,
    outputTokens: 42,
  });
  assertEquals(deltas, ['Hel', 'lo']);
  assertEquals(sent.model, 'claude-opus-5-6');
  assertEquals(sent.stream, true);
  assertEquals(sent.fallbacks, 'default');
  assertEquals(beta, 'server-side-fallback-2026-07-01');
});
