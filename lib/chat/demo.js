import { upcomingPact } from './model.js';
import { pactEndDate } from '../pact/dates.js';

const MESSAGES_KEY = 'pactpal-demo-chat-messages';
export const DEMO_PACTS_KEY = 'pactpal-demo-pacts';

export function demoMessages(profile, partner) {
  const sample = [
    [partner.id, 24, "Hey! I've been going over the notes for the final. I think we should focus on the recursion section tomorrow."],
    [profile.id, 26, "Sounds good. I'll bring my textbook and the practice problems."],
    [partner.id, 28, "Perfect. I'll send you the virtual room link 15 mins before we start."],
  ];
  return sample.map(([sender_id, minute, body], index) => ({
    id: `demo-message-${index + 1}`,
    sender_id,
    recipient_id: sender_id === profile.id ? partner.id : profile.id,
    body,
    created_at: new Date(2026, 10, 9, 10, minute).toISOString(),
  }));
}

export function demoPact(partnerId, noPact) {
  const pacts = JSON.parse(window.localStorage.getItem(DEMO_PACTS_KEY) ?? '[]');
  const next = upcomingPact(pacts
    .filter((pact) => pact.partner_id === partnerId)
    .map((pact) => ({
      ...pact,
      end_date: pactEndDate(pact.start_date, pact.length_weeks),
      pact_breaks: pact.breaks,
    })));
  if (next || noPact) return next;
  return {
    title: 'Upcoming session',
    status: 'Confirmed',
    time: 'Tue, Nov 10 • 6:00–8:00 PM • Virtual',
    details: 'CS 101 Final Prep • Week 1 of 4',
    sample: true,
  };
}

export function readDemoMessages() {
  return JSON.parse(window.localStorage.getItem(MESSAGES_KEY) ?? '[]');
}

export function saveDemoMessage(message) {
  const messages = readDemoMessages();
  const previous = messages.find(({ id }) => id === message.id);
  if (previous) return previous;
  const saved = { ...message, created_at: new Date().toISOString() };
  window.localStorage.setItem(MESSAGES_KEY, JSON.stringify([...messages, saved]));
  return saved;
}
