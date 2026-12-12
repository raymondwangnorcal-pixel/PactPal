import { ApiError, looksLikeNetworkError } from './errors.js';
import { profilePayload, profilePreferences } from '../profile/model.js';
import { toProfile } from './supabase.js';

const FIELDS = 'id, display_name, year, major, goals, preferred_times, partner_preference, study_format, checkin_freq, pressure';
const SAVE_ERROR = "Couldn't save. Try again.";
const STORAGE_KEY = 'pactpal-demo-profile';

export async function signedInUser(supabase, message) {
  const { data, error } = await supabase.auth.getUser();
  if (error && (looksLikeNetworkError(error) || (
    error.name !== 'AuthSessionMissingError' && ![401, 403].includes(error.status)
  ))) throw error;
  if (!data?.user) throw new ApiError('auth', message, error);
  return data.user.id;
}

function checkedPayload(preferences) {
  const payload = profilePayload(preferences);
  if (!payload) throw new ApiError('server', 'Review your goals, study times and preferences.');
  return payload;
}

export function supabaseProfileApi(supabase) {
  return {
    async loadProfile() {
      const id = await signedInUser(supabase, 'Sign in to view your profile.');
      const { data, error } = await supabase.from('profiles').select(FIELDS).eq('id', id).maybeSingle();
      if (error) throw error;
      if (!data) throw new ApiError('server', "We couldn't find your profile. Ask your team to set up your PactPal account.");
      return toProfile(data);
    },

    async saveProfile(profileId, preferences) {
      const payload = checkedPayload(preferences);
      const id = await signedInUser(supabase, 'Sign in again to save your profile.');
      if (id !== profileId) throw new ApiError('auth', 'Your account changed. Reopen Profile before saving.');
      const { data, error } = await supabase.from('profiles')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', id).select(FIELDS).single();
      if (error) throw new ApiError('server', SAVE_ERROR, error);
      return toProfile(data);
    },
  };
}

export function readDemoProfile(profile) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    return saved?.id === profile.id ? { ...profile, ...profilePreferences(saved) } : profile;
  } catch {
    return profile;
  }
}

export function demoProfileApi(profile, { fail = null, latency = 700 }) {
  const delay = () => new Promise((resolve) => setTimeout(resolve, latency));
  let attempts = 0;
  return {
    async loadProfile() {
      await delay();
      if (fail === 'load') throw new ApiError('network', "Couldn't load your profile.");
      return readDemoProfile(profile);
    },
    async saveProfile(profileId, preferences) {
      const payload = checkedPayload(preferences);
      await delay();
      attempts += 1;
      if (profileId !== profile.id || fail === 'save-always' || (fail === 'save' && attempts === 1)) {
        throw new ApiError('network', SAVE_ERROR);
      }
      const saved = toProfile({
        id: profile.id, display_name: profile.displayName, year: profile.year, major: profile.major, ...payload,
      });
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      return saved;
    },
  };
}
