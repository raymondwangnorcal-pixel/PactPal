import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_PARTNER, DEMO_PROFILE } from '../lib/api/demo.js';
import { ApiError } from '../lib/api/errors.js';
import { demoHomeApi } from '../lib/api/home.js';
import { demoProfileApi, supabaseProfileApi } from '../lib/api/profile.js';
import { chooseHomeSession, homeSessionStatus, homeSessionView, meetingUrl } from '../lib/home/model.js';
import { addProfileGoal, addProfileTime, profileChanged, profilePayload, profilePreferences } from '../lib/profile/model.js';

const pact = {
  name: 'Finals prep',
  start_date: '2026-11-09',
  length_weeks: 4,
  pact_milestones: [{ week: 1, title: 'Review recursions' }],
};
const session = {
  id: 'session-1', session_date: '2026-11-10', start_time: '18:00:00', end_time: '20:00:00',
  location_type: 'virtual', planned_tasks: ['Review notes'],
};
const at = (hours, minutes = 0) => new Date(2026, 10, 10, hours, minutes);

test('Home uses a persisted session, milestone, and submission to decide status and task progress', () => {
  assert.deepEqual([at(17, 44), at(17, 45), at(18), at(20)].map((now) => homeSessionStatus(session, 'me', now)),
    ['upcoming', 'soon', 'live', 'due']);
  const complete = {
    ...session, check_ins: [
      { user_id: 'me', tasks: [{ title: 'Review notes', done: true }] },
      { user_id: 'partner' },
    ],
  };
  const view = homeSessionView(complete, pact, 'me', at(20));
  assert.equal(view.status, 'complete');
  assert.equal(view.partnerCheckedIn, true);
  assert.equal(view.milestone, 'Review recursions');
  assert.equal(view.pact, 'Finals prep • Week 1 of 4');
  assert.deepEqual(view.tasks, complete.check_ins[0].tasks);
});

test('Home prioritizes a session that needs a check-in and advances after submission', () => {
  const next = { ...session, id: 'next', session_date: '2026-11-11' };
  assert.equal(chooseHomeSession(session, next, 'me', at(20)).id, session.id);
  const submitted = { ...session, check_ins: [{ user_id: 'me' }] };
  assert.equal(chooseHomeSession(submitted, next, 'me', at(20)).id, next.id);
  assert.equal(chooseHomeSession(null, null, 'me', at(20)), null);
});

test('Home only surfaces HTTPS links to recognized meeting rooms', () => {
  assert.equal(meetingUrl([
    { body: 'https://meet.google.com.other.example/abc-defg-hij' },
    { body: 'Show up at https://meet.google.com/abc-defg-hij.' },
  ]), 'https://meet.google.com/abc-defg-hij');
  assert.equal(meetingUrl([{ body: 'http://zoom.us/j/123 https://zoom.us/pricing https://test.edu' }]), null);
});

test('Home demo can load each Figma state and surfaces a failure', async () => {
  const load = (homeState, fail) => demoHomeApi(DEMO_PROFILE, DEMO_PARTNER, { homeState, fail, latency: 0 }).loadHome();
  assert.equal((await load()).session.status, 'soon');
  assert.equal((await load('empty')).hasPact, false);
  assert.equal((await load('due')).session.status, 'due');
  assert.equal((await load('no-link')).link, null);
  await assert.rejects(load(null, 'load'), /Couldn't load your dashboard/);
});

test('Profile validates and normalizes goals and times, and detects dirty preferences', () => {
  const saved = profilePreferences(DEMO_PROFILE);
  const changed = { ...saved, partnerPreference: 'invite', goals: ['  Exam practice '] };
  assert.equal(profileChanged({ ...saved, goals: [...saved.goals].reverse() }, saved), false);
  assert.equal(profileChanged(changed, saved), true);
  assert.deepEqual(profilePayload(changed).goals, ['Exam practice']);
  assert.equal(profilePayload(changed).partner_preference, 'invite');
  assert.equal(profilePayload({ ...changed, goals: ['  '] }), null);
  assert.equal(profilePayload({ ...changed, preferredTimes: [{ days: [8], start: '18:00', end: '19:00' }] }), null);
  assert.deepEqual(addProfileGoal(saved.goals, ' finals prep '), { goal: 'Finals prep' });
  assert.deepEqual(addProfileGoal(saved.goals, ' '), { error: 'Enter a goal.' });
  assert.equal(addProfileTime(saved.preferredTimes, saved.preferredTimes[0]), saved.preferredTimes);
  assert.deepEqual(addProfileTime([], { days: [0, 2, 2], start: '15:00', end: '16:00' }),
    [{ days: [2, 0], start: '15:00', end: '16:00' }]);
});

test('Profile demo retains saved preferences across reload and a failed save leaves them unchanged', async (t) => {
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const items = new Map();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => items.set(key, value),
    } },
  });
  t.after(() => {
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else delete globalThis.window;
  });
  const api = demoProfileApi(DEMO_PROFILE, { fail: 'save', latency: 0 });
  const initial = await api.loadProfile();
  const changed = { ...profilePreferences(initial), pressure: 'firm', goals: ['Research'] };
  await assert.rejects(api.saveProfile(initial.id, changed), /Couldn't save/);
  assert.deepEqual(await api.loadProfile(), initial);
  const saved = await api.saveProfile(initial.id, changed);
  const reloaded = await demoProfileApi(DEMO_PROFILE, { latency: 0 }).loadProfile();
  assert.deepEqual(reloaded, saved);
  assert.equal(reloaded.pressure, 'firm');
  await assert.rejects(demoProfileApi(DEMO_PROFILE, { fail: 'load', latency: 0 }).loadProfile(), /Couldn't load/);
});

test('Profile refuses to use a loaded profile draft after the session changes accounts', async () => {
  const api = supabaseProfileApi({
    auth: { getUser: async () => ({ data: { user: { id: 'different' } }, error: null }) },
    from() { assert.fail('The backend should not write a draft to a different account'); },
  });
  await assert.rejects(api.saveProfile(DEMO_PROFILE.id, profilePreferences(DEMO_PROFILE)),
    (error) => error instanceof ApiError && error.kind === 'auth');
});
