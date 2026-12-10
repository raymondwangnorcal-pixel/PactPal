// Supabase backend. Reads go through row-level security (see
// supabase/migrations); creating a Pact calls the `create_pact` database
// function so the Pact, its milestones and its breaks save together or not at all.

import { ApiError, looksLikeNetworkError } from './errors.js';

const STATUS_BY_MODE = { current: 'pending', match: 'matching', invite: 'invited' };

function toProfile(row) {
  return {
    id: row.id,
    displayName: row.display_name,
    year: row.year,
    major: row.major,
    goals: row.goals ?? [],
    preferredTimes: row.preferred_times ?? [],
    studyFormat: row.study_format,
    checkinFreq: row.checkin_freq,
    pressure: row.pressure,
  };
}

function fail(error, fallbackMessage) {
  if (error instanceof ApiError) return error;
  if (looksLikeNetworkError(error)) {
    return new ApiError('network', `${fallbackMessage} Check your connection and try again.`, error);
  }
  return new ApiError('server', fallbackMessage, error);
}

export function createSupabaseApi(supabase) {
  return {
    mode: 'supabase',

    async loadCreatePactContext() {
      const loadMessage = "Couldn't load your Pact settings.";
      try {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError || !auth?.user) {
          throw new ApiError('auth', 'Sign in to create a Pact.', authError);
        }
        const userId = auth.user.id;

        const { data: profileRow, error: profileError } = await supabase
          .from('profiles')
          .select('id, display_name, year, major, goals, preferred_times, study_format, checkin_freq, pressure')
          .eq('id', userId)
          .maybeSingle();
        if (profileError) throw profileError;
        if (!profileRow) {
          throw new ApiError('server', "We couldn't find your Profile. Set it up first, then come back.");
        }

        const { data: links, error: linkError } = await supabase
          .from('partnerships')
          .select('partner_id')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(1);
        if (linkError) throw linkError;

        let currentPartner = null;
        if (links.length > 0) {
          const { data: partnerRow, error: partnerError } = await supabase
            .from('profiles')
            .select('id, display_name, year, major')
            .eq('id', links[0].partner_id)
            .maybeSingle();
          if (partnerError) throw partnerError;
          if (partnerRow) {
            currentPartner = {
              id: partnerRow.id,
              displayName: partnerRow.display_name,
              year: partnerRow.year,
              major: partnerRow.major,
            };
          }
        }

        return { profile: toProfile(profileRow), currentPartner };
      } catch (error) {
        throw fail(error, loadMessage);
      }
    },

    async createPact(payload) {
      try {
        const { data, error } = await supabase.rpc('create_pact', { p: payload });
        if (error) {
          // P0001 = a message raised on purpose inside create_pact; show it.
          if (error.code === 'P0001' && error.message) {
            throw new ApiError('server', `Couldn't send. ${error.message}`, error);
          }
          throw error;
        }
        return { id: data, status: STATUS_BY_MODE[payload.partner_mode] };
      } catch (error) {
        throw fail(error, "Couldn't send. Try again.");
      }
    },
  };
}
