import { addDays, parseDate, todayString } from '../pact/dates.js';
import { formatTimeRange } from '../pact/times.js';

export const MESSAGE_LIMIT = 2000;

export function messageBody(value) {
  const body = value.trim();
  return body && [...body].length <= MESSAGE_LIMIT ? body : null;
}

const dateLabel = new Intl.DateTimeFormat('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
});
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

// Pact times are weekly availability windows in the viewer's local calendar.
export function upcomingPact(pacts, now = new Date()) {
  const today = todayString(now);
  const currentTime = now.toTimeString().slice(0, 5);
  let next = null;

  for (const pact of pacts) {
    if (!['active', 'pending'].includes(pact.status) || pact.end_date < today) continue;
    const slots = pact.times.filter((slot) =>
      Array.isArray(slot?.days) && clock.test(slot.start) && clock.test(slot.end) && slot.end > slot.start,
    );
    if (!slots.length) continue;

    for (let day = pact.start_date > today ? pact.start_date : today; day <= pact.end_date; day = addDays(day, 1)) {
      if (next && day > next.day) break;
      if ((pact.pact_breaks ?? []).some((pause) => day >= pause.start_date && day <= pause.end_date)) continue;

      const weekday = parseDate(day).getUTCDay();
      const slot = slots
        .filter(({ days, start }) => days.includes(weekday) && (day !== today || start > currentTime))
        .sort((a, b) => a.start.localeCompare(b.start))[0];
      if (!slot) continue;

      if (!next || day < next.day || slot.start < next.slot.start ||
          (slot.start === next.slot.start && pact.status === 'active' && next.pact.status === 'pending')) {
        next = { pact, day, slot };
      }
      break;
    }
  }

  if (!next) return null;
  const { pact, day, slot } = next;
  const week = Math.floor((parseDate(day) - parseDate(pact.start_date)) / (7 * 86_400_000)) + 1;
  const location = pact.location_type === 'virtual' ? 'Virtual' : 'In person';
  return {
    title: 'Upcoming pact',
    status: pact.status === 'pending' ? 'Pending' : 'Planned',
    time: `${dateLabel.format(parseDate(day))} • ${formatTimeRange(slot.start, slot.end)} • ${location}`,
    details: `${pact.name} • Week ${week} of ${pact.length_weeks}`,
  };
}
