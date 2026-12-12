// Demo backend: runs with no Supabase project. It uses the shared team
// scenario (Jamie Lee and Alex Chen), waits like a real network, and saves
// Pacts to localStorage. URL options let you show every state in a demo:
//   ?demo-fail=load        loading fails (shows the retry card)
//   ?demo-fail=save        the first send fails, a retry succeeds
//   ?demo-fail=save-always every send fails
//   ?demo-partner=none     no current partner (empty partner state)
//   ?demo-slow=1           3-second delays, to show loading and sending states
// Check-in only:
//   ?demo-session=none     nothing is due (empty state)
//   ?demo-partner=waiting  the partner hasn't checked in yet
//   ?demo-reset=1          forget the saved check-in and show the form again

import { ApiError } from './errors.js';
import { formatTimeRange } from '../pact/times.js';
import { todayString } from '../pact/dates.js';
import { DEMO_PACTS_KEY, demoMessages, demoPact, readDemoMessages, saveDemoMessage } from '../chat/demo.js';
import { messageBody } from '../chat/model.js';
import { readDemoProfile } from './profile.js';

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

const CHECKIN_KEY = 'pactpal-demo-checkins';

// The Check In frame in Figma: CS 101 Final Prep, week 1 of 4.
export const DEMO_PACT = { id: 'demo-pact-cs101', name: 'CS 101 Final Prep', week: 1, lengthWeeks: 4 };
export const DEMO_MILESTONE = 'Finish recursion notes';
export const DEMO_TASKS = [
  { id: 'demo-task-1', title: 'Review recursion notes', done: true },
  { id: 'demo-task-2', title: 'Practice problems 1–10', done: true },
  { id: 'demo-task-3', title: 'Summarize key formulas', done: false },
];

function readCheckIns() {
  try {
    return JSON.parse(window.localStorage.getItem(CHECKIN_KEY) ?? '{}');
  } catch {
    return {}; // storage blocked or not in a browser
  }
}

function writeCheckIns(value) {
  try {
    window.localStorage.setItem(CHECKIN_KEY, JSON.stringify(value));
  } catch {
    // Private browsing can block storage; the demo still works without it.
  }
}

const STATUS_BY_MODE = { current: 'pending', match: 'matching', invite: 'invited' };

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function demoOptionsFrom(searchParams) {
  return {
    fail: searchParams?.get('demo-fail') ?? null,
    noPartner: searchParams?.get('demo-partner') === 'none',
    partnerWaiting: searchParams?.get('demo-partner') === 'waiting',
    noSession: searchParams?.get('demo-session') === 'none',
    reset: searchParams?.get('demo-reset') === '1',
    emptyChat: searchParams?.get('demo-chat') === 'empty',
    noPact: searchParams?.get('demo-pact') === 'none',
    latency: searchParams?.get('demo-slow') ? 3000 : 700,
  };
}

export function createDemoApi(options = {}) {
  const {
    fail = null, noPartner = false, emptyChat = false, noPact = false, latency = 700,
    partnerWaiting = false, noSession = false, reset = false,
  } = options;
  let saveAttempts = 0;
  let messageAttempts = 0;
  let resetDone = false;

  return {
    mode: 'demo',

    async loadChat() {
      await wait(latency);
      if (fail === 'load') {
        throw new ApiError('network', "Couldn't load the conversation. Check your connection and try again.");
      }
      const userId = DEMO_PROFILE.id;
      if (noPartner) return { userId, partner: null, messages: [], pact: null };

      const samples = emptyChat ? [] : demoMessages(DEMO_PROFILE, DEMO_PARTNER);
      return {
        userId,
        partner: DEMO_PARTNER,
        messages: [...samples, ...readDemoMessages()],
        pact: demoPact(DEMO_PARTNER.id, noPact),
      };
    },

    async sendMessage(message) {
      const body = messageBody(message.body);
      if (!body) throw new ApiError('server', 'Enter a message of 1–2,000 characters.');
      await wait(latency);
      messageAttempts += 1;
      if (fail === 'save-always' || (fail === 'save' && messageAttempts === 1)) {
        throw new ApiError('network', "Couldn't send the message.");
      }
      return saveDemoMessage({ ...message, body });
    },

    async loadCreatePactContext() {
      await wait(latency);
      if (fail === 'load') {
        throw new ApiError('network', "Couldn't load your Pact settings. Check your connection and try again.");
      }
      return {
        profile: readDemoProfile(DEMO_PROFILE),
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
        const saved = JSON.parse(window.localStorage.getItem(DEMO_PACTS_KEY) ?? '[]');
        window.localStorage.setItem(DEMO_PACTS_KEY, JSON.stringify([...saved, pact]));
      } catch {
        // Private browsing can block storage; the demo still works without it.
      }
      return { id: pact.id, status: pact.status };
    },

    /**
     * Everything the Check-in screen needs: the session that is due (or null),
     * the partner's status, this session's tasks, and the user's own check-in
     * if they already sent one.
     */
    async loadCheckInContext(today = todayString()) {
      await wait(latency);
      if (fail === 'load') {
        throw new ApiError('network', "Couldn't load your check-in. Check your connection and try again.");
      }
      if (noSession) {
        return { pact: DEMO_PACT, partner: DEMO_PARTNER, session: null, nextSession: 'Tomorrow, 6–8 PM' };
      }
      const session = {
        id: `demo-session-${today}`,
        date: today,
        timeLabel: formatTimeRange('18:00', '20:00'),
        location: 'Virtual',
        status: 'due',
      };
      if (reset && !resetDone) {
        const all = readCheckIns();
        delete all[session.id];
        writeCheckIns(all);
        resetDone = true;
      }
      // 8:05 PM as in Figma, unless that is still in the future on the demo day.
      const scheduled = new Date(`${today}T20:05:00`);
      const partnerAt = new Date(Math.min(scheduled.getTime(), Date.now() - 5 * 60 * 1000));
      return {
        pact: DEMO_PACT,
        partner: DEMO_PARTNER,
        partnerCheckIn: partnerWaiting ? null : { at: partnerAt.toISOString(), kind: 'attended' },
        session,
        milestone: DEMO_MILESTONE,
        tasks: DEMO_TASKS,
        myCheckIn: readCheckIns()[session.id] ?? null,
      };
    },

    async submitCheckIn(payload) {
      await wait(latency);
      saveAttempts += 1;
      if (fail === 'save-always' || (fail === 'save' && saveAttempts === 1)) {
        throw new ApiError('network', "Couldn't submit your check-in. Try again.");
      }
      const checkIn = { id: `demo-checkin-${Date.now()}`, created_at: new Date().toISOString(), ...payload };
      writeCheckIns({ ...readCheckIns(), [payload.session_id]: checkIn });
      return checkIn;
    },

    async undoCheckIn(sessionId) {
      await wait(Math.min(latency, 300));
      const all = readCheckIns();
      delete all[sessionId];
      writeCheckIns(all);
    },
  };
}
