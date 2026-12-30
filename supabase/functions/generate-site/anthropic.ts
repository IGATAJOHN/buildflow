import Anthropic from '@anthropic-ai/sdk';
import type { SiteModel } from '../_shared/sitegen/model.ts';

const MODEL = 'claude-opus-5-6';
/** Also the cost ceiling of one request. */
const MAX_TOKENS = 32_000;

export function createAnthropicModel(apiKey: string, fetchFn?: typeof fetch): SiteModel {
  // One retry: the function has a hard time limit, so failing quickly beats waiting.
  const client = new Anthropic({ apiKey, maxRetries: 1, fetch: fetchFn });
  return {
    async generate({ system, prompt, signal, onText, onUsage }) {
      // Raw events instead of the stream helper: Edge Functions get only 2s of CPU time.
      const stream = await client.beta.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        output_config: { effort: 'medium' },
        // Retries a request declined by a safety classifier on the recommended fallback model.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: prompt }],
        stream: true,
      }, { signal });

      const chunks: string[] = [];
      let stopReason: string | null = null;
      let inputTokens = 0;
      let outputTokens = 0;
      for await (const event of stream) {
        if (event.type === 'message_start') {
          const usage = event.message.usage;
          inputTokens = usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) +
            (usage.cache_read_input_tokens ?? 0);
          outputTokens = usage.output_tokens;
          onUsage({ inputTokens, outputTokens });
        } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          chunks.push(event.delta.text);
          onText(event.delta.text);
        } else if (event.type === 'message_delta') {
          stopReason = event.delta.stop_reason;
          outputTokens = event.usage.output_tokens;
          onUsage({ inputTokens, outputTokens });
        }
      }
      return { text: chunks.join(''), stopReason, inputTokens, outputTokens };
    },
  };
}
