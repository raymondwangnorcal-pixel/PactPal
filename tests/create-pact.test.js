import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formatDateRange, formatLongDate, isDateString, pactEndDate, upcomingMonday } from '../lib/pact/dates.js';
import { formatSlot, formatTimeRange, validateSlot } from '../lib/pact/times.js';
import {
  createInitialState,
  isDirty,
  isEmailOrPhone,
  nextOpenWeek,
  pactReducer,
  toPayload,
  validateBreak,
  validatePact,
} from '../lib/pact/form.js';
import { DEMO_PARTNER, DEMO_PROFILE, createDemoApi } from '../lib/api/demo.js';

const TODAY = '2026-11-04'; // a Wednesday
const context = { profile: DEMO_PROFILE, currentPartner: DEMO_PARTNER };

function filledState(overrides = {}) {
  const state = createInitialState(context, TODAY);
  return { ...state, name: 'CS 101 Final Prep', ...overrides };
}

test('dates: the Figma example (Mon Nov 9 + 4 weeks) ends Sun Dec 6', () => {
  assert.equal(pactEndDate('2026-11-09', 4), '2026-12-06');
  assert.equal(formatLongDate('2026-11-09'), 'Mon, Nov 9, 2026');
  assert.equal(formatLongDate('2026-12-06'), 'Sun, Dec 6, 2026');
});

test('dates: upcoming Monday, ranges and validity', () => {
  assert.equal(upcomingMonday('2026-11-04'), '2026-11-09'); // Wed -> next Mon
  assert.equal(upcomingMonday('2026-11-09'), '2026-11-09'); // Mon stays
  assert.equal(upcomingMonday('2026-11-08'), '2026-11-09'); // Sun -> Mon
  assert.equal(formatDateRange('2026-11-23', '2026-11-29'), 'Nov 23–29');
  assert.equal(formatDateRange('2026-11-30', '2026-12-02'), 'Nov 30–Dec 2');
  assert.equal(isDateString('2026-02-31'), false);
  assert.equal(isDateString(''), false);
});

test('times: labels match the Figma chips', () => {
  assert.equal(formatSlot({ days: [1, 2, 3, 4, 5], start: '18:00', end: '20:00' }), 'Weekdays 6–8 PM');
  assert.equal(formatSlot({ days: [0], start: '14:00', end: '16:00' }), 'Sundays 2–4 PM');
  assert.equal(formatTimeRange('11:00', '13:30'), '11 AM–1:30 PM');
  assert.equal(formatSlot({ days: [5, 1, 3], start: '09:00', end: '10:00' }), 'Mon, Wed, Fri 9–10 AM');
  assert.equal(validateSlot({ days: [], start: '18:00', end: '20:00' }), 'Pick at least one day.');
  assert.equal(validateSlot({ days: [1], start: '20:00', end: '18:00' }), 'End time must be after the start time.');
});

test('initial state takes its defaults from the Profile', () => {
  const s = createInitialState(context, TODAY);
  assert.equal(s.partnerMode, 'current');
  assert.equal(s.goalType, 'Finals prep');
  assert.equal(s.startDate, '2026-11-09');
  assert.equal(s.lengthWeeks, 4);
  assert.equal(s.times.length, 2);
  assert.ok(s.times.every((t) => t.selected));
  assert.equal(s.locationType, 'virtual');
  assert.equal(s.checkinFreq, 'daily');
  assert.equal(s.pressure, 'supportive');
});

test('with no current partner the form starts on "Find a new partner"', () => {
  const s = createInitialState({ ...context, currentPartner: null }, TODAY);
  assert.equal(s.partnerMode, 'match');
});

test('validation: an untouched form only needs a name', () => {
  const errors = validatePact(createInitialState(context, TODAY), context, TODAY);
  assert.deepEqual(Object.keys(errors), ['name']);
  assert.equal(errors.name, 'Give your Pact a name.');
  assert.deepEqual(validatePact(filledState(), context, TODAY), {});
});

test('validation: errors come back in screen order', () => {
  const s = filledState({ name: '  ', goalType: null, startDate: '2026-11-01', locationType: null });
  s.times = s.times.map((t) => ({ ...t, selected: false }));
  assert.deepEqual(Object.keys(validatePact(s, context, TODAY)), ['name', 'goalType', 'startDate', 'times', 'locationType']);
});

test('validation: invite needs a contact or a copied link', () => {
  let s = filledState({ partnerMode: 'invite' });
  assert.match(validatePact(s, context, TODAY).inviteContact, /email or phone/);
  s = { ...s, inviteContact: 'not an email' };
  assert.equal(validatePact(s, context, TODAY).inviteContact, 'Enter a valid email or phone number.');
  s = { ...s, inviteContact: 'friend@columbia.edu' };
  assert.equal(validatePact(s, context, TODAY).inviteContact, undefined);
  s = { ...s, inviteContact: '', inviteLinkCopied: true };
  assert.equal(validatePact(s, context, TODAY).inviteContact, undefined);
  assert.ok(isEmailOrPhone('(212) 555-0123'));
});

test('milestones: next open week, and shortening the Pact flags late ones', () => {
  let s = filledState();
  s = pactReducer(s, { type: 'addMilestone' });
  s = pactReducer(s, { type: 'addMilestone' });
  assert.deepEqual(s.milestones.map((m) => m.week), [1, 2]);
  const [first, second] = s.milestones;
  s = pactReducer(s, { type: 'updateMilestone', id: first.id, changes: { title: 'Finish recursion notes' } });
  s = pactReducer(s, { type: 'updateMilestone', id: second.id, changes: { week: 4, title: 'Full mock final' } });
  assert.equal(nextOpenWeek(s), 2);
  assert.deepEqual(validatePact(s, context, TODAY), {});

  s = pactReducer(s, { type: 'set', field: 'lengthWeeks', value: 2 });
  const errors = validatePact(s, context, TODAY);
  assert.match(errors[`milestone-${second.id}`], /Week 4 is after this Pact ends/);
});

test('milestones: remove then undo puts it back in the same place', () => {
  let s = filledState();
  s = pactReducer(s, { type: 'addMilestone' });
  s = pactReducer(s, { type: 'addMilestone' });
  const removed = s.milestones[0];
  s = pactReducer(s, { type: 'removeMilestone', id: removed.id });
  assert.equal(s.milestones.length, 1);
  s = pactReducer(s, { type: 'restoreMilestone', milestone: removed, index: 0 });
  assert.equal(s.milestones[0].id, removed.id);
});

test('breaks: must sit inside the Pact and not overlap', () => {
  let s = filledState(); // Nov 9 - Dec 6
  assert.equal(validateBreak({ start: '2026-11-23', end: '2026-11-29' }, s), null);
  assert.match(validateBreak({ start: '2026-12-05', end: '2026-12-08' }, s), /inside the Pact/);
  assert.match(validateBreak({ start: '2026-11-29', end: '2026-11-23' }, s), /end on or after/);
  s = pactReducer(s, { type: 'addBreak', start: '2026-11-23', end: '2026-11-29' });
  assert.match(validateBreak({ start: '2026-11-28', end: '2026-11-30' }, s), /overlaps/);
});

test('sessions per week stays between 1 and 7', () => {
  let s = filledState();
  s = pactReducer(s, { type: 'setSessions', value: 0 });
  assert.equal(s.sessionsPerWeek, 1);
  s = pactReducer(s, { type: 'setSessions', value: 9 });
  assert.equal(s.sessionsPerWeek, 7);
});

test('adding a time that already exists just turns it back on', () => {
  let s = filledState();
  s = pactReducer(s, { type: 'toggleTime', id: s.times[0].id });
  s = pactReducer(s, { type: 'addTime', slot: { days: [5, 4, 3, 2, 1], start: '18:00', end: '20:00' } });
  assert.equal(s.times.length, 2);
  assert.ok(s.times[0].selected);
});

test('payload matches the database columns', () => {
  let s = filledState();
  s = pactReducer(s, { type: 'addMilestone' });
  s = pactReducer(s, { type: 'updateMilestone', id: s.milestones[0].id, changes: { title: ' Finish recursion notes ' } });
  const p = toPayload(s, context);
  assert.equal(p.partner_mode, 'current');
  assert.equal(p.partner_id, 'demo-alex');
  assert.equal(p.invite_token, null);
  assert.equal(p.start_date, '2026-11-09');
  assert.deepEqual(p.milestones, [{ week: 1, title: 'Finish recursion notes' }]);
  assert.equal(p.times.length, 2);
  assert.equal(p.location_text, null);
});

test('dirty check ignores the invite token but notices real edits', () => {
  const initial = createInitialState(context, TODAY);
  assert.equal(isDirty({ ...initial, inviteToken: 'other' }, initial), false);
  assert.equal(isDirty({ ...initial, name: 'x' }, initial), true);
});

test('demo API: "save" fails once, then a retry succeeds', async () => {
  const api = createDemoApi({ fail: 'save', latency: 0 });
  const payload = toPayload(filledState(), context);
  await assert.rejects(api.createPact(payload), (e) => e.kind === 'network');
  globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} } };
  const result = await api.createPact(payload);
  assert.equal(result.status, 'pending');
});
