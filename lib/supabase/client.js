import { createBrowserClient } from '@supabase/ssr';

// Next.js inlines NEXT_PUBLIC_ variables at build time, so they must be read
// with direct property access like this.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

let client = null;

/** One shared browser client; it keeps the signed-in session in cookies. */
export function getSupabaseBrowserClient() {
  if (!isSupabaseConfigured()) return null;
  if (!client) client = createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}
