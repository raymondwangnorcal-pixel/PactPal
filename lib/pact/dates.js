// Date-only helpers. A date is a 'YYYY-MM-DD' string, the same format as
// <input type="date"> and a Postgres `date`. All math runs in UTC so the
// user's time zone can never shift a day.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateString(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  return toDateString(parseDate(value)) === value; // rejects 2026-02-31
}

export function parseDate(value) {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toDateString(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(value, days) {
  const date = parseDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return toDateString(date);
}

/** Today's date on the user's own calendar. */
export function todayString(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** The next Monday on or after `today`. */
export function upcomingMonday(today) {
  const dayOfWeek = parseDate(today).getUTCDay(); // 0 = Sunday
  return addDays(today, (8 - dayOfWeek) % 7);
}

/** Last day of a Pact: a 4-week Pact starting Mon Nov 9 ends Sun Dec 6. */
export function pactEndDate(startDate, lengthWeeks) {
  return addDays(startDate, lengthWeeks * 7 - 1);
}

const formatters = new Map();
function format(value, options) {
  const key = JSON.stringify(options);
  if (!formatters.has(key)) {
    formatters.set(key, new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }));
  }
  return formatters.get(key).format(parseDate(value));
}

/** "Mon, Nov 9, 2026" */
export function formatLongDate(value) {
  return format(value, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

/** "Nov 23–29", "Nov 30–Dec 2" or "Nov 23" */
export function formatDateRange(start, end) {
  const startText = format(start, { month: 'short', day: 'numeric' });
  if (start === end) return startText;
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const endText = sameMonth
    ? format(end, { day: 'numeric' })
    : format(end, { month: 'short', day: 'numeric' });
  return `${startText}–${endText}`;
}

/** "Tue, Nov 10" */
export function formatShortDate(value) {
  return format(value, { weekday: 'short', month: 'short', day: 'numeric' });
}
