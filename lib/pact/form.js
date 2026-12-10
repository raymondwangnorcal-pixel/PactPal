// Create a Pact form: initial state, reducer, validation and the payload sent
// to the backend. No React or browser APIs here, so it is unit-tested directly.

import { addDays, isDateString, pactEndDate, upcomingMonday } from './dates.js';
import { normalizeSlot, slotKey } from './times.js';

export const NAME_MAX = 40;
export const LENGTH_OPTIONS = [2, 4, 6];
export const SESSIONS_MIN = 1;
export const SESSIONS_MAX = 7;
export const MILESTONE_MAX = 80;
export const GOAL_MAX = 30;

export const CHECKIN_OPTIONS = [
  { value: 'daily', label: 'Daily', detail: 'A reminder every day at 6 PM.' },
  { value: 'weekly', label: 'Weekly', detail: 'One reminder on Sundays at 6 PM.' },
  { value: 'before_sessions', label: 'Before sessions', detail: 'A reminder 15 minutes before each session.' },
];

export const PRESSURE_OPTIONS = [
  { value: 'gentle', label: 'Gentle', detail: 'An optional nudge. No follow-up.' },
  { value: 'supportive', label: 'Supportive', detail: 'One reminder plus some encouragement.' },
  { value: 'firm', label: 'Firm', detail: 'One reminder, plus one follow-up if you miss a check-in.' },
];

export const PARTNER_MODES = ['current', 'match', 'invite'];

let idCounter = 0;
export function makeId(prefix = 'id') {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

function makeToken() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * @param context  { profile, currentPartner } from the API
 * @param today    'YYYY-MM-DD'
 */
export function createInitialState(context, today) {
  const { profile, currentPartner } = context;
  const goals = profile.goals.length > 0 ? [...profile.goals] : [];
  return {
    name: '',
    goalOptions: goals,
    goalType: goals[0] ?? null,
    partnerMode: currentPartner ? 'current' : 'match',
    inviteContact: '',
    inviteToken: makeToken(),
    inviteLinkCopied: false,
    startDate: upcomingMonday(today),
    lengthWeeks: 4,
    breaks: [],
    milestones: [],
    sessionsPerWeek: 2,
    times: profile.preferredTimes.map((slot) => ({
      id: makeId('time'),
      ...normalizeSlot(slot),
      selected: true,
    })),
    locationType: profile.studyFormat === 'in_person' || profile.studyFormat === 'virtual'
      ? profile.studyFormat
      : null,
    locationText: '',
    checkinFreq: profile.checkinFreq ?? 'daily',
    pressure: profile.pressure ?? 'supportive',
  };
}

/** Lowest week in the Pact that has no milestone yet, or null. */
export function nextOpenWeek(state) {
  const used = new Set(state.milestones.map((m) => m.week));
  for (let week = 1; week <= state.lengthWeeks; week += 1) {
    if (!used.has(week)) return week;
  }
  return null;
}

export function pactReducer(state, action) {
  switch (action.type) {
    case 'set':
      return { ...state, [action.field]: action.value };

    case 'addGoal': {
      const goal = action.goal.trim();
      const existing = state.goalOptions.find((g) => g.toLowerCase() === goal.toLowerCase());
      if (existing) return { ...state, goalType: existing };
      return { ...state, goalOptions: [...state.goalOptions, goal], goalType: goal };
    }

    case 'setSessions': {
      const value = Math.min(SESSIONS_MAX, Math.max(SESSIONS_MIN, action.value));
      return { ...state, sessionsPerWeek: value };
    }

    case 'toggleTime':
      return {
        ...state,
        times: state.times.map((t) => (t.id === action.id ? { ...t, selected: !t.selected } : t)),
      };

    case 'addTime': {
      const slot = normalizeSlot(action.slot);
      const match = state.times.find((t) => slotKey(t) === slotKey(slot));
      if (match) {
        return { ...state, times: state.times.map((t) => (t === match ? { ...t, selected: true } : t)) };
      }
      return { ...state, times: [...state.times, { id: makeId('time'), ...slot, selected: true }] };
    }

    case 'addMilestone': {
      const week = nextOpenWeek(state);
      if (week === null) return state;
      return { ...state, milestones: [...state.milestones, { id: makeId('milestone'), week, title: '' }] };
    }

    case 'updateMilestone':
      return {
        ...state,
        milestones: state.milestones.map((m) => (m.id === action.id ? { ...m, ...action.changes } : m)),
      };

    case 'removeMilestone':
      return { ...state, milestones: state.milestones.filter((m) => m.id !== action.id) };

    case 'restoreMilestone': {
      const milestones = [...state.milestones];
      milestones.splice(Math.min(action.index, milestones.length), 0, action.milestone);
      return { ...state, milestones };
    }

    case 'addBreak':
      return {
        ...state,
        breaks: [...state.breaks, { id: makeId('break'), start: action.start, end: action.end }]
          .sort((a, b) => a.start.localeCompare(b.start)),
      };

    case 'removeBreak':
      return { ...state, breaks: state.breaks.filter((b) => b.id !== action.id) };

    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function isEmailOrPhone(value) {
  const v = value.trim();
  if (EMAIL_RE.test(v)) return true;
  const digits = v.replace(/[\s().+-]/g, '');
  return /^\d{7,15}$/.test(digits);
}

/** Checks a planned break against the Pact dates and the other breaks. */
export function validateBreak(candidate, state, ignoreId = null) {
  if (!isDateString(candidate.start) || !isDateString(candidate.end)) return 'Pick a start and end date.';
  if (candidate.end < candidate.start) return 'The break has to end on or after the day it starts.';
  const pactEnd = pactEndDate(state.startDate, state.lengthWeeks);
  if (candidate.start < state.startDate || candidate.end > pactEnd) {
    return "Breaks have to fall inside the Pact's dates.";
  }
  const overlaps = state.breaks.some(
    (b) => b.id !== ignoreId && candidate.start <= b.end && b.start <= candidate.end,
  );
  if (overlaps) return 'This overlaps another break.';
  return null;
}

/**
 * Returns { [fieldKey]: message } in the order the fields appear on screen,
 * so the first key is where focus should go.
 */
export function validatePact(state, context, today) {
  const errors = {};

  if (!state.name.trim()) errors.name = 'Give your Pact a name.';
  else if (state.name.trim().length > NAME_MAX) errors.name = `Keep the name to ${NAME_MAX} characters.`;

  if (!state.goalType) errors.goalType = 'Pick a goal type.';

  if (state.partnerMode === 'current' && !context.currentPartner) {
    errors.partner = "You don't have a current partner. Find a new partner or invite a friend.";
  }
  if (state.partnerMode === 'invite') {
    const contact = state.inviteContact.trim();
    if (contact && !isEmailOrPhone(contact)) {
      errors.inviteContact = 'Enter a valid email or phone number.';
    } else if (!contact && !state.inviteLinkCopied) {
      errors.inviteContact = "Add your friend's email or phone, or copy the invite link.";
    }
  }

  if (!isDateString(state.startDate)) errors.startDate = 'Pick a start date.';
  else if (state.startDate < today) errors.startDate = 'Pick a start date from today on.';

  if (isDateString(state.startDate)) {
    for (const b of state.breaks) {
      const message = validateBreak(b, state, b.id);
      if (message) errors[`break-${b.id}`] = message;
    }
  }

  const seenWeeks = new Set();
  for (const m of state.milestones) {
    if (m.week > state.lengthWeeks) {
      errors[`milestone-${m.id}`] = `Week ${m.week} is after this Pact ends. Pick another week or remove it.`;
    } else if (seenWeeks.has(m.week)) {
      errors[`milestone-${m.id}`] = `Week ${m.week} already has a milestone.`;
    } else if (!m.title.trim()) {
      errors[`milestone-${m.id}`] = 'Say what you want done, or remove this milestone.';
    }
    seenWeeks.add(m.week);
  }

  if (!state.times.some((t) => t.selected)) errors.times = 'Pick at least one time.';

  if (!state.locationType) errors.locationType = 'Pick in person or virtual.';

  return errors;
}

/** The body sent to the backend (snake_case to match the database). */
export function toPayload(state, context) {
  return {
    name: state.name.trim(),
    goal_type: state.goalType,
    partner_mode: state.partnerMode,
    partner_id: state.partnerMode === 'current' ? context.currentPartner.id : null,
    invite_contact: state.partnerMode === 'invite' ? state.inviteContact.trim() || null : null,
    invite_token: state.partnerMode === 'invite' ? state.inviteToken : null,
    start_date: state.startDate,
    length_weeks: state.lengthWeeks,
    sessions_per_week: state.sessionsPerWeek,
    times: state.times.filter((t) => t.selected).map(normalizeSlot),
    location_type: state.locationType,
    location_text: state.locationType === 'in_person' ? state.locationText.trim() || null : null,
    checkin_freq: state.checkinFreq,
    pressure: state.pressure,
    milestones: [...state.milestones]
      .sort((a, b) => a.week - b.week)
      .map((m) => ({ week: m.week, title: m.title.trim() })),
    breaks: state.breaks.map((b) => ({ start_date: b.start, end_date: b.end })),
  };
}

/** Whether the user has changed anything worth asking before throwing away. */
export function isDirty(state, initial) {
  const strip = ({ inviteToken, inviteLinkCopied, ...rest }) => rest;
  const comparable = (s) => JSON.stringify({
    ...strip(s),
    times: s.times.map(({ id, ...t }) => t),
    milestones: s.milestones.map(({ id, ...m }) => m),
    breaks: s.breaks.map(({ id, ...b }) => b),
  });
  return comparable(state) !== comparable(initial);
}

/** Suggested dates when the user opens "Add planned break": week 2 of the Pact. */
export function suggestedBreak(state) {
  const start = isDateString(state.startDate) ? addDays(state.startDate, 7) : state.startDate;
  return { start, end: isDateString(start) ? addDays(start, 6) : start };
}
