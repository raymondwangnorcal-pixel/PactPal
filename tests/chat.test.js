import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoApi, DEMO_PARTNER, DEMO_PROFILE } from '../lib/api/demo.js';
import { messageBody, upcomingPact, MESSAGE_LIMIT } from '../lib/chat/model.js';

const pact = {
  name: 'CS 101 Final Prep',
  status: 'active',
  start_date: '2026-11-09',
  end_date: '2026-12-06',
  length_weeks: 4,
  location_type: 'virtual',
  times: [
    { days: [1, 2], start: '18:00', end: '20:00' },
    { days: [1, 2], start: '09:00', end: '10:00' },
  ],
};
const mondayAfterNine = new Date(2026, 10, 9, 9, 15);

function browserStorage(t) {
  const items = new Map();
  const oldWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => items.set(key, value),
    },
  };
  t.after(() => {
    if (oldWindow) globalThis.window = oldWindow;
    else delete globalThis.window;
  });
}

const draft = {
  id: 'test-send',
  sender_id: DEMO_PROFILE.id,
  recipient_id: DEMO_PARTNER.id,
  body: '  Ready to study!  ',
};

test('rejects blank and oversized messages and trims surrounding whitespace', () => {
  assert.equal(messageBody(' \t\n\u00a0\u2003'), null);
  assert.equal(messageBody('abc'.repeat(MESSAGE_LIMIT)), null);
  assert.equal(messageBody('📖'.repeat(MESSAGE_LIMIT))?.length, MESSAGE_LIMIT * 2);
  assert.equal(messageBody(draft.body), 'Ready to study!');
});

test('picks the next future scheduled slot and skips planned breaks and expired pacts', () => {
  const cancelled = { ...pact, name: 'Cancelled', status: 'cancelled' };
  const expired = { ...pact, name: 'Expired', end_date: '2026-11-08' };
  const paused = { ...pact, pact_breaks: [{ start_date: '2026-11-09', end_date: '2026-11-09' }] };
  const upcoming = upcomingPact([cancelled, expired, paused], mondayAfterNine);
  assert.deepEqual(upcoming, {
    title: 'Upcoming pact',
    status: 'Planned',
    time: 'Tue, Nov 10 • 9–10 AM • Virtual',
    details: 'CS 101 Final Prep • Week 1 of 4',
  });
  assert.equal(upcomingPact([expired, cancelled], mondayAfterNine), null);
});

test('shows a pending pact as pending and prefers the active pact when times tie', () => {
  const pending = { ...pact, name: 'Pending Pact', status: 'pending' };
  const next = upcomingPact([pending], mondayAfterNine);
  assert.equal(next.status, 'Pending');
  assert.match(next.time, /Mon, Nov 9 • 6–8 PM/);
  assert.equal(upcomingPact([pending, pact], mondayAfterNine).status, 'Planned');
});

test('demo send failure retains a retryable ID and successful sends survive API recreation', async (t) => {
  browserStorage(t);
  const api = createDemoApi({ fail: 'save', latency: 0 });
  const initial = await api.loadChat();
  assert.deepEqual(initial.messages.map((message) => message.sender_id), [DEMO_PARTNER.id, DEMO_PROFILE.id, DEMO_PARTNER.id]);
  assert.equal(initial.pact.sample, true);

  await assert.rejects(api.sendMessage({ ...draft, body: ' \t ' }), /1–2,000/);
  await assert.rejects(api.sendMessage(draft), /Couldn't send/);
  assert.equal((await api.loadChat()).messages.length, 3);
  const saved = await api.sendMessage(draft);
  assert.equal(saved.body, 'Ready to study!');
  assert.ok(Number.isFinite(Date.parse(saved.created_at)));
  const reloaded = await createDemoApi({ latency: 0 }).loadChat();
  assert.deepEqual(reloaded.messages.at(-1), saved);
  assert.deepEqual(await api.sendMessage(draft), saved);
  assert.equal((await api.loadChat()).messages.length, 4);
});

test('demo exposes load failure, no partner, empty history and no upcoming pact', async (t) => {
  browserStorage(t);
  await assert.rejects(createDemoApi({ latency: 0, fail: 'load' }).loadChat(), /Couldn't load/);
  assert.equal((await createDemoApi({ latency: 0, noPartner: true }).loadChat()).partner, null);
  const empty = await createDemoApi({ latency: 0, emptyChat: true, noPact: true }).loadChat();
  assert.deepEqual(empty.messages, []);
  assert.equal(empty.pact, null);
});

test('Chat uses the upcoming demo pact created by the existing Pact flow', async (t) => {
  browserStorage(t);
  const now = new Date();
  const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    .toLocaleDateString('sv-SE');
  const api = createDemoApi({ latency: 0 });
  await api.createPact({
    name: 'Created in New Pact',
    partner_mode: 'current',
    partner_id: DEMO_PARTNER.id,
    start_date: startDate,
    length_weeks: pact.length_weeks,
    times: pact.times,
    location_type: pact.location_type,
  });
  const chat = await api.loadChat();
  assert.match(chat.pact.details, /Created in New Pact/);
  assert.equal(chat.pact.status, 'Pending');
});
