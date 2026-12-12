// Which session is the Check-in screen about? Pure helpers, shared by the
// Supabase backend and the tests. Dates are 'YYYY-MM-DD', times 'HH:MM[:SS]'.

import { formatShortDate, parseDate } from '../pact/dates.js';
import { formatTimeRange } from '../pact/times.js';

const hhmm = (time) => time.slice(0, 5);

/** "18:05" on the user's own clock. */
export function clockString(now = new Date()) {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/**
 * The session to check in for: the most recent one that has already started.
 * It stays "due" after it ends, so a late check-in is still possible, until
 * the next session starts.
 */
export function pickDueSession(sessions, today, clock) {
  const started = sessions
    .filter((s) => s.session_date < today || (s.session_date === today && hhmm(s.start_time) <= clock))
    .sort((a, b) => `${b.session_date} ${b.start_time}`.localeCompare(`${a.session_date} ${a.start_time}`));
  return started[0] ?? null;
}

/** Week 1 starts on the Pact's start date. */
export function weekOf(startDate, sessionDate) {
  const days = Math.round((parseDate(sessionDate) - parseDate(startDate)) / 86400000);
  return Math.floor(days / 7) + 1;
}

export function sessionTimeLabel(session) {
  return formatTimeRange(hhmm(session.start_time), hhmm(session.end_time));
}

/** "Mon, Dec 14, 6–8 PM" for the "nothing due yet" card. */
export function nextSessionLabel(session) {
  return `${formatShortDate(session.session_date)}, ${sessionTimeLabel(session)}`;
}

export const LOCATION_LABEL = { virtual: 'Virtual', in_person: 'In person' };
