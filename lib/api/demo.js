// Demo backend: runs with no Supabase project. It uses the shared team
// scenario (Jamie Lee and Alex Chen), waits like a real network, and saves
// Pacts to localStorage. URL options let you show every state in a demo:
//   ?demo-fail=load        loading fails (shows the retry card)
//   ?demo-fail=save        the first send fails, a retry succeeds
//   ?demo-fail=save-always every send fails
//   ?demo-partner=none     no current partner (empty partner state)
//   ?demo-slow=1           3-second delays, to show loading and sending states

import { ApiError } from './errors.js';

export const DEMO_PROFILE = {
  id: 'demo-jamie',
  displayName: 'Jamie Lee',
  year: 'Sophomore',
  major: 'Computer Science',
  goals: ['Finals prep', 'Project sprints', 'Weekly review'],
  preferredTimes: [
    { days: [1, 2, 3, 4, 5], start: '18:00', end: '20:00' },
    { days: [0], start: '14:00', end: '16:00' },
  ],
  studyFormat: 'virtual',
  checkinFreq: 'daily',
  pressure: 'supportive',
};

export const DEMO_PARTNER = {
  id: 'demo-alex',
  displayName: 'Alex Chen',
  year: 'Sophomore',
  major: 'Computer Science',
};

const STORAGE_KEY = 'pactpal-demo-pacts';

const STATUS_BY_MODE = { current: 'pending', match: 'matching', invite: 'invited' };

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function demoOptionsFrom(searchParams) {
  return {
    fail: searchParams?.get('demo-fail') ?? null,
    noPartner: searchParams?.get('demo-partner') === 'none',
    latency: searchParams?.get('demo-slow') ? 3000 : 700,
  };
}

export function createDemoApi(options = {}) {
  const { fail = null, noPartner = false, latency = 700 } = options;
  let saveAttempts = 0;

  return {
    mode: 'demo',

    async loadCreatePactContext() {
      await wait(latency);
      if (fail === 'load') {
        throw new ApiError('network', "Couldn't load your Pact settings. Check your connection and try again.");
      }
      return {
        profile: DEMO_PROFILE,
        currentPartner: noPartner ? null : DEMO_PARTNER,
      };
    },

    async createPact(payload) {
      await wait(latency);
      saveAttempts += 1;
      if (fail === 'save-always' || (fail === 'save' && saveAttempts === 1)) {
        throw new ApiError('network', "Couldn't send. Try again.");
      }
      const pact = {
        id: `demo-pact-${Date.now()}`,
        status: STATUS_BY_MODE[payload.partner_mode],
        created_at: new Date().toISOString(),
        ...payload,
      };
      try {
        const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...saved, pact]));
      } catch {
        // Private browsing can block storage; the demo still works without it.
      }
      return { id: pact.id, status: pact.status };
    },
  };
}
