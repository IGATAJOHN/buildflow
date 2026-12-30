import type { SupabaseClient } from '@supabase/supabase-js';
import { RepositoryError, UnauthorizedError } from './errors.ts';

export interface AuthUser {
  id: string;
  email?: string;
}

/** Verifies a user access token. Resolves to null for missing/invalid/expired tokens. */
export interface AuthVerifier {
  verify(accessToken: string): Promise<AuthUser | null>;
}

/** Extracts the token from `Authorization: Bearer <token>`; null when absent or malformed. */
export function extractBearerToken(req: Request): string | null {
  const header = req.headers.get('Authorization');
  if (!header) return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match ? match[1] : null;
}

/** The signed-in user, or a 401. */
export async function requireUser(req: Request, auth: AuthVerifier): Promise<AuthUser> {
  const token = extractBearerToken(req);
  if (!token) throw new UnauthorizedError('Missing bearer token.');
  const user = await auth.verify(token);
  if (!user) throw new UnauthorizedError('Invalid or expired token.');
  return user;
}

/** Verifies tokens against Supabase Auth (`auth.getUser(jwt)`). */
export class SupabaseAuthVerifier implements AuthVerifier {
  constructor(private readonly client: SupabaseClient) {}

  async verify(accessToken: string): Promise<AuthUser | null> {
    const { data, error } = await this.client.auth.getUser(accessToken);
    if (error) {
      // 4xx from Auth means the token is bad; anything else is an infrastructure failure.
      const status = (error as { status?: number }).status;
      if (!status || status >= 500) {
        throw new RepositoryError('Auth verification failed', { cause: error });
      }
      return null;
    }
    if (!data.user) return null;
    return { id: data.user.id, email: data.user.email ?? undefined };
  }
}
