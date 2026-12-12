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
