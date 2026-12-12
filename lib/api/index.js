import { createDemoApi, DEMO_PARTNER, DEMO_PROFILE, demoOptionsFrom } from './demo.js';
import { createSupabaseApi } from './supabase.js';
import { demoHomeApi, supabaseHomeApi } from './home.js';
import { demoProfileApi, supabaseProfileApi } from './profile.js';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '../supabase/client.js';

/**
 * Picks the backend: Supabase when it is configured, otherwise the demo.
 * `?demo=1` forces the demo even when Supabase is set up, so the failure
 * states can be shown on the live site.
 */
export function getApi(searchParams) {
  const forceDemo = searchParams?.get('demo') === '1';
  if (isSupabaseConfigured() && !forceDemo) {
    const client = getSupabaseBrowserClient();
    return { ...createSupabaseApi(client), ...supabaseHomeApi(client), ...supabaseProfileApi(client) };
  }
  const options = demoOptionsFrom(searchParams);
  return {
    ...createDemoApi(options),
    ...demoHomeApi(DEMO_PROFILE, DEMO_PARTNER, { ...options, homeState: searchParams?.get('demo-home') }),
    ...demoProfileApi({ ...DEMO_PROFILE, studyFormat: 'in_person' }, options),
  };
}

export { ApiError, withTimeout } from './errors.js';
