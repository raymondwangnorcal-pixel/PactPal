import { CHECKIN_OPTIONS, PRESSURE_OPTIONS } from '../pact/form.js';
import { normalizeSlot, slotKey } from '../pact/times.js';

export const DEFAULT_GOALS = ['Finals prep', 'Project sprints', 'Weekly review'];
export const GOAL_LIMIT = 30;
export const PARTNER_OPTIONS = [{ value: 'match', label: 'New partner' }, { value: 'invite', label: 'Friend' }];
export const STUDY_OPTIONS = [{ value: 'in_person', label: 'In person' }, { value: 'virtual', label: 'Virtual' }, { value: 'either', label: 'Either' }];
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

export function profilePreferences(profile) {
  return {
    goals: profile.goals ?? [],
    partnerPreference: profile.partnerPreference ?? 'match',
    preferredTimes: profile.preferredTimes ?? [],
    studyFormat: profile.studyFormat,
    checkinFreq: profile.checkinFreq,
    pressure: profile.pressure,
  };
}

export function addProfileGoal(goals, input) {
  const name = input.trim();
  if (!name) return { error: 'Enter a goal.' };
  if (name.length > GOAL_LIMIT) return { error: `Keep your goal to ${GOAL_LIMIT} characters.` };
  const previous = goals.find((goal) => goal.toLowerCase() === name.toLowerCase());
  return { goal: previous ?? name };
}

function isStudyWindow(slot) {
  return Array.isArray(slot?.days) && slot.days.length > 0
    && slot.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    && clock.test(slot.start) && clock.test(slot.end) && slot.start < slot.end;
}

export function addProfileTime(times, slot) {
  if (!isStudyWindow(slot)) return times;
  const normalized = normalizeSlot(slot);
  return times.some((time) => slotKey(time) === slotKey(normalized)) ? times : [...times, normalized];
}

export function profileChanged(draft, saved) {
  const { goals, preferredTimes, ...options } = draft;
  return Object.keys(options).some((key) => options[key] !== saved[key])
    || JSON.stringify([...goals].sort()) !== JSON.stringify([...saved.goals].sort())
    || JSON.stringify(preferredTimes.map(slotKey).sort()) !== JSON.stringify(saved.preferredTimes.map(slotKey).sort());
}

export function profilePayload(draft) {
  const validOptions = [
    [PARTNER_OPTIONS, draft.partnerPreference],
    [STUDY_OPTIONS, draft.studyFormat],
    [CHECKIN_OPTIONS, draft.checkinFreq],
    [PRESSURE_OPTIONS, draft.pressure],
  ].every(([options, value]) => options.some((option) => option.value === value));
  if (!validOptions || !draft.preferredTimes.every(isStudyWindow) ||
      draft.goals.some((goal) => addProfileGoal([], goal).error)) return null;
  return {
    goals: [...new Set(draft.goals.map((goal) => goal.trim()))],
    preferred_times: draft.preferredTimes.map(normalizeSlot),
    partner_preference: draft.partnerPreference,
    study_format: draft.studyFormat,
    checkin_freq: draft.checkinFreq,
    pressure: draft.pressure,
  };
}
