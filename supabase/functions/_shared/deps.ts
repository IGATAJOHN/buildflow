/**
 * Composition root: the only module that reads configuration and constructs the Supabase
 * client. Imported exclusively by each function's `index.ts`; handlers receive dependencies
 * through `createHandler(deps)` so they can be tested with in-memory fakes.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { type AuthVerifier, SupabaseAuthVerifier } from './auth.ts';
import { type AppConfig, getConfig } from './config.ts';
import { consoleJsonLogger, type Logger } from './http.ts';
import { SupabaseGithubStore } from './github/store.ts';
import { SupabasePurchaseRepository } from './billing/purchases.ts';
import { SupabaseSiteRepository } from './repository.ts';

export interface AppDeps {
  config: AppConfig;
  repository: SupabaseSiteRepository;
  purchases: SupabasePurchaseRepository;
  githubStore: SupabaseGithubStore;
  auth: AuthVerifier;
  logger: Logger;
}

let cached: AppDeps | undefined;

function createServiceClient(config: AppConfig): SupabaseClient {
  // Service-role client: server-side only, never returned to callers.
  return createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Builds real dependencies on first use and reuses them for the isolate's lifetime. */
export function getAppDeps(): AppDeps {
  if (!cached) {
    const config = getConfig();
    const client = createServiceClient(config);
    cached = {
      config,
      repository: new SupabaseSiteRepository(client),
      purchases: new SupabasePurchaseRepository(client),
      githubStore: new SupabaseGithubStore(client),
      auth: new SupabaseAuthVerifier(client),
      logger: consoleJsonLogger,
    };
  }
  return cached;
}
