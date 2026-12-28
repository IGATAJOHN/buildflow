import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database';

let instance: SupabaseClient<Database> | undefined;

export function getSupabaseClient(): SupabaseClient<Database> {
  if (instance) return instance;

  const url = import.meta.env.VITE_SUPABASE_URL || (import.meta.env.DEV ? window.location.origin : '');
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');

  instance = createClient<Database>(url, key, {
    auth: { autoRefreshToken: true, detectSessionInUrl: true, persistSession: true },
  });
  return instance;
}