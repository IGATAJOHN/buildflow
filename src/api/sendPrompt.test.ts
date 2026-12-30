import { afterEach, describe, expect, it, vi } from 'vitest';
import { supabaseClient } from './supabaseClient';

vi.mock('../lib/supabase/client', () => ({
  getSupabaseClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } }, error: null }) },
  }),
}));

const stream = (...chunks: string[]) =>
  new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
        controller.close();
      },
    }),
  );
const send = (response: Response | Error, onProgress = vi.fn()) => {
  const fetch = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal('fetch', fetch);
  return supabaseClient.sendPrompt('site', 'hi', onProgress);
};

describe('live client: sendPrompt', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reports progress, even when events are split across chunks', async () => {
    const onProgress = vi.fn();
    await send(stream(': working\n\nevent: prog', 'ress\ndata: {"label":"Writing"}\n', '\nevent: done\ndata: {}\n\n'), onProgress);
    expect(onProgress.mock.calls).toEqual([['Writing']]);
  });

  it('distinguishes a dropped connection from a rejected message', async () => {
    await expect(send(stream('event: progress\ndata: {"label":"x"}\n\n'))).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    await expect(send(new TypeError('offline'))).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(
      send(Response.json({ error: { code: 'RATE_LIMITED', message: 'Limit' } }, { status: 429 })),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED', message: 'Limit' });
  });
});
