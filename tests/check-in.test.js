import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  LIMITS,
  checkInReducer,
  createInitialState,
  describeCheckIn,
  isDirty,
  tasksSummary,
  toPayload,
  validateCheckIn,
  validatePhoto,
  validateTaskTitle,
} from '../lib/checkin/form.js';
import { formatShortDate } from '../lib/pact/dates.js';
import { createDemoApi } from '../lib/api/demo.js';

const TODAY = '2026-11-10'; // the Tuesday in the Figma frame

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, value),
  };
}

async function loadContext(options = {}) {
  globalThis.window = { localStorage: memoryStorage() };
  const api = createDemoApi({ latency: 0, ...options });
  return { api, context: await api.loadCheckInContext(TODAY) };
}

test('demo context matches the Figma Check In frame', async () => {
  const { context } = await loadContext();
  assert.equal(context.pact.name, 'CS 101 Final Prep');
  assert.equal(formatShortDate(context.session.date), 'Tue, Nov 10');
  assert.equal(context.session.timeLabel, '6–8 PM');
  assert.equal(context.milestone, 'Finish recursion notes');
  assert.equal(tasksSummary(context.tasks), '2 of 3 done');
  assert.ok(context.partnerCheckIn.at);
  assert.equal(context.myCheckIn, null);
});

test('attendance is required and nothing is preselected', async () => {
  const { context } = await loadContext();
  const state = createInitialState(context);
  assert.equal(state.attendance, null);
  assert.deepEqual(validateCheckIn(state), { attendance: 'Choose whether you attended.' });
  assert.deepEqual(validateCheckIn(checkInReducer(state, { type: 'setAttendance', value: 'partly' })), {});
});

test('tasks: toggle, add, remove and restore', async () => {
  const { context } = await loadContext();
  let state = createInitialState(context);
  state = checkInReducer(state, { type: 'toggleTask', id: 'demo-task-3' });
  assert.equal(tasksSummary(state.tasks), '3 of 3 done');

  state = checkInReducer(state, { type: 'addTask', title: '  Redo problem 7 ' });
  const added = state.tasks.at(-1);
  assert.equal(added.title, 'Redo problem 7');
  assert.equal(added.added, true);
  assert.equal(tasksSummary(state.tasks), '3 of 4 done');

  state = checkInReducer(state, { type: 'removeTask', id: added.id });
  assert.equal(state.tasks.length, 3);
  state = checkInReducer(state, { type: 'restoreTask', task: added, index: 3 });
  assert.equal(state.tasks.at(-1).title, 'Redo problem 7');

  // The loaded context is never mutated.
  assert.equal(context.tasks[2].done, false);
});

test('task and photo validation', async () => {
  const { context } = await loadContext();
  const { tasks } = createInitialState(context);
  assert.equal(validateTaskTitle('   ', tasks), 'Type a task first.');
  assert.equal(validateTaskTitle('review recursion notes', tasks), 'That task is already on the list.');
  assert.equal(validateTaskTitle('Something new', tasks), null);
  const full = Array.from({ length: LIMITS.tasks }, (_, i) => ({ id: i, title: `t${i}`, done: false }));
  assert.match(validateTaskTitle('One more', full), /up to 8 tasks/);

  assert.equal(validatePhoto({ type: 'image/png', size: 1000 }), null);
  assert.match(validatePhoto({ type: 'application/pdf', size: 1000 }), /image file/);
  assert.match(validatePhoto({ type: 'image/jpeg', size: LIMITS.photoBytes + 1 }), /over 5 MB/);
});

test('dirty check notices real edits only', async () => {
  const { context } = await loadContext();
  const initial = createInitialState(context);
  assert.equal(isDirty(initial, initial), false);
  assert.equal(isDirty(checkInReducer(initial, { type: 'setNote', value: '   ' }), initial), false);
  assert.equal(isDirty(checkInReducer(initial, { type: 'setNote', value: 'Went well' }), initial), true);
  assert.equal(isDirty(checkInReducer(initial, { type: 'toggleTask', id: 'demo-task-1' }), initial), true);
});

test('note is capped at the limit', async () => {
  const { context } = await loadContext();
  const state = checkInReducer(createInitialState(context), { type: 'setNote', value: 'x'.repeat(500) });
  assert.equal(state.note.length, LIMITS.note);
});

test('payloads: attended and planned break', async () => {
  const { context } = await loadContext();
  let state = createInitialState(context);
  state = checkInReducer(state, { type: 'setAttendance', value: 'yes' });
  state = checkInReducer(state, { type: 'setNote', value: ' Good session ' });

  const attended = toPayload(state, context);
  assert.equal(attended.kind, 'attended');
  assert.equal(attended.attendance, 'yes');
  assert.equal(attended.note, 'Good session');
  assert.deepEqual(attended.tasks[0], { title: 'Review recursion notes', done: true });
  assert.deepEqual(describeCheckIn(attended), ['Attended', 'Tasks: 2 of 3 done', 'Note: "Good session"']);

  const onBreak = toPayload(state, context, 'planned_break');
  assert.equal(onBreak.attendance, null);
  assert.deepEqual(onBreak.tasks, []);
  assert.deepEqual(describeCheckIn(onBreak), ['Planned break']);
});

test('demo API: submit saves, reload shows it, undo clears it', async () => {
  const { api, context } = await loadContext();
  const state = checkInReducer(createInitialState(context), { type: 'setAttendance', value: 'no' });
  const saved = await api.submitCheckIn(toPayload(state, context));
  assert.equal(saved.attendance, 'no');

  const again = await api.loadCheckInContext(TODAY);
  assert.equal(again.myCheckIn.id, saved.id);

  await api.undoCheckIn(context.session.id);
  assert.equal((await api.loadCheckInContext(TODAY)).myCheckIn, null);
});

test('demo API: failure and empty-state options', async () => {
  const failing = createDemoApi({ fail: 'load', latency: 0 });
  await assert.rejects(failing.loadCheckInContext(TODAY), (e) => e.kind === 'network');

  const { api, context } = await loadContext({ fail: 'save' });
  const payload = toPayload({ ...createInitialState(context), attendance: 'yes' }, context);
  await assert.rejects(api.submitCheckIn(payload), (e) => e.kind === 'network');
  assert.equal((await api.submitCheckIn(payload)).attendance, 'yes'); // retry succeeds

  const empty = await loadContext({ noSession: true });
  assert.equal(empty.context.session, null);
  const waiting = await loadContext({ partnerWaiting: true });
  assert.equal(waiting.context.partnerCheckIn, null);
});

// ---- Supabase backend, against a stand-in client ----
import { nextSessionLabel, pickDueSession, weekOf } from '../lib/checkin/sessions.js';
import { createSupabaseApi } from '../lib/api/supabase.js';

const SESSIONS = [
  { id: 's-thu', pact_id: 'p1', session_date: '2026-12-10', start_time: '18:00:00', end_time: '20:00:00', location_type: 'virtual', planned_tasks: ['A'] },
  { id: 's-fri', pact_id: 'p1', session_date: '2026-12-11', start_time: '18:00:00', end_time: '20:00:00', location_type: 'virtual', planned_tasks: ['A', 'B'] },
  { id: 's-sun', pact_id: 'p1', session_date: '2026-12-13', start_time: '14:00:00', end_time: '16:00:00', location_type: 'in_person', planned_tasks: [] },
];

test('due session: the latest one that has started', () => {
  assert.equal(pickDueSession(SESSIONS, '2026-12-11', '17:59').id, 's-thu'); // Friday's hasn't started
  assert.equal(pickDueSession(SESSIONS, '2026-12-11', '18:00').id, 's-fri');
  assert.equal(pickDueSession(SESSIONS, '2026-12-12', '09:00').id, 's-fri'); // Saturday: still Friday's
  assert.equal(pickDueSession(SESSIONS, '2026-12-13', '15:00').id, 's-sun');
  assert.equal(pickDueSession(SESSIONS, '2026-12-09', '23:00'), null);
  assert.equal(weekOf('2026-12-07', '2026-12-07'), 1);
  assert.equal(weekOf('2026-12-07', '2026-12-13'), 1);
  assert.equal(weekOf('2026-12-07', '2026-12-14'), 2);
  assert.equal(nextSessionLabel(SESSIONS[2]), 'Sun, Dec 13, 2–4 PM');
});

/** Minimal stand-in for supabase-js: filters rows in memory. */
function fakeSupabase(tables, userId = 'jamie') {
  const calls = [];
  function query(table) {
    let rows = [...(tables[table] ?? [])];
    let mode = 'select';
    let inserted = null;
    const orders = [];
    const sortRows = () => {
      rows = [...rows].sort((a, b) => {
        for (const [col, dir] of orders) {
          const diff = String(a[col]).localeCompare(String(b[col]));
          if (diff !== 0) return dir * diff;
        }
        return 0;
      });
    };
    const q = {
      select() { return q; },
      insert(row) {
        mode = 'insert';
        inserted = { id: `new-${tables[table].length}`, created_at: '2026-12-11T23:30:00Z', ...row };
        return q;
      },
      delete() { mode = 'delete'; return q; },
      eq(col, value) { rows = rows.filter((r) => r[col] === value); return q; },
      in(col, values) { rows = rows.filter((r) => values.includes(r[col])); return q; },
      lte(col, value) { rows = rows.filter((r) => r[col] <= value); return q; },
      gte(col, value) { rows = rows.filter((r) => r[col] >= value); return q; },
      // Like PostgREST: the first order() is the main key, later ones break ties.
      order(col, { ascending }) { orders.push([col, ascending ? 1 : -1]); sortRows(); return q; },
      limit(n) { rows = rows.slice(0, n); return q; },
      maybeSingle() { return Promise.resolve({ data: rows[0] ?? null, error: null }); },
      single() { return q.then((r) => ({ data: Array.isArray(r.data) ? r.data[0] : r.data, error: r.error })); },
      then(resolve, reject) {
        calls.push(`${mode} ${table}`);
        if (mode === 'insert') {
          if (tables[table].some((r) => r.session_id === inserted.session_id && r.user_id === inserted.user_id)) {
            return Promise.resolve({ data: null, error: { code: '23505', message: 'duplicate key' } }).then(resolve, reject);
          }
          tables[table].push(inserted);
          return Promise.resolve({ data: [inserted], error: null }).then(resolve, reject);
        }
        if (mode === 'delete') {
          tables[table] = tables[table].filter((r) => !rows.includes(r));
          return Promise.resolve({ error: null }).then(resolve, reject);
        }
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
      },
    };
    return q;
  }
  return {
    calls,
    auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null }, error: null }) },
    from: query,
  };
}

function liveTables() {
  return {
    pacts: [
      { id: 'p1', name: 'CS 101 Final Prep', status: 'active', start_date: '2026-12-07', length_weeks: 4, creator_id: 'jamie', partner_id: 'alex' },
      { id: 'p0', name: 'Pending one', status: 'pending', start_date: '2026-12-14', length_weeks: 4, creator_id: 'jamie', partner_id: 'alex' },
    ],
    profiles: [{ id: 'jamie', display_name: 'Jamie Lee' }, { id: 'alex', display_name: 'Alex Chen' }],
    sessions: SESSIONS.map((s) => ({ ...s })),
    pact_milestones: [{ pact_id: 'p1', week: 1, title: 'Finish recursion notes' }],
    check_ins: [{ id: 'c1', session_id: 's-fri', user_id: 'alex', kind: 'attended', attendance: 'yes', tasks: [], note: null, created_at: '2026-12-12T01:05:00Z' }],
  };
}

test('Supabase backend: loads the due session, partner status and milestone', async () => {
  const api = createSupabaseApi(fakeSupabase(liveTables()));
  const context = await api.loadCheckInContext('2026-12-11', '19:55');
  assert.equal(context.pact.name, 'CS 101 Final Prep');
  assert.equal(context.pact.week, 1);
  assert.equal(context.partner.displayName, 'Alex Chen');
  assert.equal(context.session.id, 's-fri');
  assert.equal(context.session.timeLabel, '6–8 PM');
  assert.equal(context.session.location, 'Virtual');
  assert.equal(context.milestone, 'Finish recursion notes');
  assert.deepEqual(context.tasks.map((t) => t.title), ['A', 'B']);
  assert.equal(context.partnerCheckIn.kind, 'attended');
  assert.equal(context.myCheckIn, null);
});

test('Supabase backend: submit, duplicate, reload and undo', async () => {
  const api = createSupabaseApi(fakeSupabase(liveTables()));
  const context = await api.loadCheckInContext('2026-12-11', '19:55');
  const state = checkInReducer(createInitialState(context), { type: 'setAttendance', value: 'partly' });
  const saved = await api.submitCheckIn(toPayload(state, context));
  assert.equal(saved.attendance, 'partly');
  assert.deepEqual(describeCheckIn(saved), ['Attended part of it', 'Tasks: 0 of 2 done']);

  await assert.rejects(api.submitCheckIn(toPayload(state, context)), (e) => e.kind === 'server' && /already checked in/.test(e.userMessage));
  assert.equal((await api.loadCheckInContext('2026-12-11', '19:55')).myCheckIn.id, saved.id);

  await api.undoCheckIn('s-fri');
  const after = await api.loadCheckInContext('2026-12-11', '19:55');
  assert.equal(after.myCheckIn, null);
  assert.ok(after.partnerCheckIn, "undo must not remove the partner's check-in");
});

test('Supabase backend: signed out, no active Pact, nothing started yet', async () => {
  await assert.rejects(
    createSupabaseApi(fakeSupabase(liveTables(), null)).loadCheckInContext('2026-12-11', '19:55'),
    (e) => e.kind === 'auth',
  );

  const noPact = liveTables();
  noPact.pacts = noPact.pacts.filter((p) => p.status !== 'active');
  assert.equal((await createSupabaseApi(fakeSupabase(noPact)).loadCheckInContext('2026-12-11', '19:55')).pact, null);

  const early = await createSupabaseApi(fakeSupabase(liveTables())).loadCheckInContext('2026-12-09', '12:00');
  assert.equal(early.session, null);
  assert.equal(early.nextSession, 'Thu, Dec 10, 6–8 PM');
});
