import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { supabaseClient } from './supabaseClient';

const respond = (data: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        name: 'Shop',
        theme: { preset: 'evergreen', accent: 'citrus' },
        publishedAt: '2026-12-17T10:00:00Z',
        pages: [{ title: 'Home', path: 'home', isHome: true, sections: [{ kind: 'contact', heading: 'Hi', body: '', data }] }],
      }),
    ),
  );

describe('live client: getPublicSite', () => {
  beforeEach(() => vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-key'));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('accepts a contact section with fields left out', async () => {
    respond({ email: 'hi@shop.example' });
    const site = await supabaseClient.getPublicSite('shop');
    expect(site.pages[0].sections[0].data).toEqual({ address: '', phone: '', email: 'hi@shop.example' });
  });

  it('still rejects fields of the wrong type', async () => {
    respond({ phone: 5 });
    await expect(supabaseClient.getPublicSite('shop')).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
  });
});
