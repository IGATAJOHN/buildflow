import { assertEquals, assertRejects } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';
import { extractBearerToken, SupabaseAuthVerifier } from './auth.ts';
import { RepositoryError } from './errors.ts';

const withAuth = (value?: string) =>
  new Request('http://localhost', value ? { headers: { Authorization: value } } : {});

Deno.test('extractBearerToken', () => {
  assertEquals(extractBearerToken(withAuth()), null);
  assertEquals(extractBearerToken(withAuth('Bearer abc.def')), 'abc.def');
  assertEquals(extractBearerToken(withAuth('bearer abc')), 'abc');
  assertEquals(extractBearerToken(withAuth('Basic abc')), null);
  assertEquals(extractBearerToken(withAuth('Bearer')), null);
  assertEquals(extractBearerToken(withAuth('Bearer a b')), null);
});

type GetUserResult = { data: { user: { id: string; email?: string } | null }; error: unknown };

function fakeClient(result: GetUserResult): SupabaseClient {
  return {
    auth: { getUser: (_jwt: string) => Promise.resolve(result) },
  } as unknown as SupabaseClient;
}

Deno.test('SupabaseAuthVerifier: returns the user for a valid token', async () => {
  const verifier = new SupabaseAuthVerifier(
    fakeClient({ data: { user: { id: 'u1', email: 'a@b.c' } }, error: null }),
  );
  assertEquals(await verifier.verify('jwt'), { id: 'u1', email: 'a@b.c' });
});

Deno.test('SupabaseAuthVerifier: null for rejected tokens', async () => {
  const verifier = new SupabaseAuthVerifier(
    fakeClient({ data: { user: null }, error: { status: 401, message: 'invalid JWT' } }),
  );
  assertEquals(await verifier.verify('jwt'), null);
});

Deno.test('SupabaseAuthVerifier: throws on auth service failure', async () => {
  const verifier = new SupabaseAuthVerifier(
    fakeClient({ data: { user: null }, error: { status: 503, message: 'down' } }),
  );
  await assertRejects(() => verifier.verify('jwt'), RepositoryError);
});
