import { assertEquals, assertStringIncludes, assertThrows } from '@std/assert';
import { ConfigError, loadConfig } from './config.ts';

const envOf = (vars: Record<string, string>) => (name: string) => vars[name];

Deno.test('loadConfig: reads required vars and defaults ALLOWED_ORIGIN to *', () => {
  const config = loadConfig(envOf({
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  }));
  assertEquals(config, {
    supabaseUrl: 'http://127.0.0.1:54321',
    serviceRoleKey: 'service-key',
    allowedOrigin: '*',
  });
});

Deno.test('loadConfig: honours ALLOWED_ORIGIN', () => {
  const config = loadConfig(envOf({
    SUPABASE_URL: 'https://x.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'k',
    ALLOWED_ORIGIN: 'https://app.example',
  }));
  assertEquals(config.allowedOrigin, 'https://app.example');
});

Deno.test('loadConfig: throws naming each missing variable', () => {
  const err = assertThrows(() => loadConfig(envOf({})), ConfigError);
  assertStringIncludes(err.message, 'SUPABASE_URL');
  assertStringIncludes(err.message, 'SUPABASE_SERVICE_ROLE_KEY');

  const onlyKey = assertThrows(
    () => loadConfig(envOf({ SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: '  ' })),
    ConfigError,
  );
  assertStringIncludes(onlyKey.message, 'SUPABASE_SERVICE_ROLE_KEY');
});

Deno.test('loadConfig: rejects a non-URL SUPABASE_URL', () => {
  assertThrows(
    () => loadConfig(envOf({ SUPABASE_URL: 'not a url', SUPABASE_SERVICE_ROLE_KEY: 'k' })),
    ConfigError,
    'absolute URL',
  );
});

Deno.test('loadConfig: defaults to Deno.env', () => {
  const saved = Deno.env.get('SUPABASE_URL');
  const savedKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  try {
    Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:54321');
    Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY');
    assertThrows(() => loadConfig(), ConfigError, 'SUPABASE_SERVICE_ROLE_KEY');
  } finally {
    saved === undefined ? Deno.env.delete('SUPABASE_URL') : Deno.env.set('SUPABASE_URL', saved);
    if (savedKey !== undefined) Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', savedKey);
  }
});
