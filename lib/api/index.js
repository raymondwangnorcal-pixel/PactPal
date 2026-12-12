import { createDemoApi, demoOptionsFrom } from './demo.js';
import { createSupabaseApi } from './supabase.js';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '../supabase/client.js';

/**
 * Picks the backend: Supabase when it is configured, otherwise the demo.
 * `?demo=1` forces the demo even when Supabase is set up, so the failure
 * states can be shown on the live site.
 */
export function getApi(searchParams) {
  const forceDemo = searchParams?.get('demo') === '1';
  if (isSupabaseConfigured() && !forceDemo) {
    return createSupabaseApi(getSupabaseBrowserClient());
  }
  return createDemoApi(demoOptionsFrom(searchParams));
}

export { ApiError, withTimeout } from './errors.js';
