import { parseDate, todayString } from '../pact/dates.js';

const shortDate = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

export function localClock(now) {
  return now.toTimeString().slice(0, 5);
}

export function homeSessionStatus(session, userId, now) {
  const start = new Date(`${session.session_date}T${session.start_time}`);
  const end = new Date(`${session.session_date}T${session.end_time}`);
  if (now >= end) {
    return session.check_ins?.some((entry) => entry.user_id === userId) ? 'complete' : 'due';
  }
  if (now >= start) return 'live';
  return start.getTime() - now.getTime() <= 15 * 60_000 ? 'soon' : 'upcoming';
}

export function chooseHomeSession(started, upcoming, userId, now) {
  if (!started) return upcoming;
  if (upcoming && homeSessionStatus(started, userId, now) === 'complete') return upcoming;
  return started;
}

export function isSameSessionDay(session, now) {
  return session.session_date === todayString(now);
}

export function homeSessionView(session, pact, userId, now) {
  const today = isSameSessionDay(session, now);
  const elapsed = parseDate(session.session_date).getTime() - parseDate(pact.start_date).getTime();
  const week = Math.floor(elapsed / (7 * 86_400_000)) + 1;
  const checkIn = session.check_ins?.find((entry) => entry.user_id === userId);
  const partnerCheckIn = session.check_ins?.find((entry) => entry.user_id !== userId);
  const tasks = Array.isArray(checkIn?.tasks)
    ? checkIn.tasks
    : (session.planned_tasks ?? []).map((title) => ({ title, done: false }));
  const start = new Date(`${session.session_date}T${session.start_time}`);
  const end = new Date(`${session.session_date}T${session.end_time}`);
  const range = time.formatRange(start, end).replace(/\s*–\s*/u, '–');
  const location = session.location_type === 'virtual' ? 'Virtual' : 'In person';
  const status = homeSessionStatus(session, userId, now);
  return {
    id: session.id,
    title: today ? "Today's session" : status === 'upcoming' || status === 'soon' ? 'Next session' : 'Latest session',
    pact: `${pact.name} • Week ${week} of ${pact.length_weeks}`,
    details: `${today ? 'Today' : shortDate.format(parseDate(session.session_date))} • ${range} • ${location}`,
    status,
    startsIn: Math.max(1, Math.ceil((start.getTime() - now.getTime()) / 60_000)),
    today,
    virtual: session.location_type === 'virtual',
    location: pact.location_text,
    tasks,
    milestone: pact.pact_milestones?.find((item) => item.week === week)?.title,
    partnerCheckedIn: Boolean(partnerCheckIn),
  };
}

export function meetingUrl(messages) {
  for (const { body } of messages) {
    for (const match of body.matchAll(/https:\/\/[^\s<>]+/gi)) {
      let url;
      try {
        url = new URL(match[0].replace(/[.,;!?)\]]+$/, ''));
      } catch {
        continue;
      }
      const host = url.hostname.toLowerCase();
      if (url.username || url.password || url.port) continue;
      if ((host === 'meet.google.com' && /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/i.test(url.pathname)) ||
          ((host === 'zoom.us' || host.endsWith('.zoom.us')) && /^\/(j|my)\/[\w.-]+/.test(url.pathname)) ||
          (host === 'teams.microsoft.com' && url.pathname.startsWith('/l/meetup-join/')) ||
          ((host === 'webex.com' || host.endsWith('.webex.com')) && url.pathname.startsWith('/meet/'))) return url.href;
    }
  }
  return null;
}
