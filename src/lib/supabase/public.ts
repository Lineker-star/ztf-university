import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Cookie-less Supabase client for reading PUBLIC CMS content on the server.
 * Uses the anon key, so Row Level Security decides what is visible.
 * Safe to use inside cached / statically-rendered server components.
 */
let cached: SupabaseClient | null = null;

export function createPublicClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!cached) {
    cached = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}
