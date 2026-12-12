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

/**
 * Check-in runs on the demo backend for now, even when Supabase is configured:
 * the sessions and check-ins tables don't exist yet. When they do, add
 * loadCheckInContext / submitCheckIn / undoCheckIn to lib/api/supabase.js and
 * replace this with getApi.
 */
export function getCheckInApi(searchParams) {
  return createDemoApi(demoOptionsFrom(searchParams));
}

export { ApiError, withTimeout } from './errors.js';
