// Study time slots: { days: [0-6], start: 'HH:MM', end: 'HH:MM' },
// with 0 = Sunday. Profile stores its preferred times in the same shape.

export const DAYS = [
  { value: 1, short: 'Mon', long: 'Monday' },
  { value: 2, short: 'Tue', long: 'Tuesday' },
  { value: 3, short: 'Wed', long: 'Wednesday' },
  { value: 4, short: 'Thu', long: 'Thursday' },
  { value: 5, short: 'Fri', long: 'Friday' },
  { value: 6, short: 'Sat', long: 'Saturday' },
  { value: 0, short: 'Sun', long: 'Sunday' },
];

const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // week starts on Monday

function sortDays(days) {
  return [...new Set(days)].sort((a, b) => DISPLAY_ORDER.indexOf(a) - DISPLAY_ORDER.indexOf(b));
}

/** "Weekdays", "Weekends", "Every day", "Sundays" or "Mon, Wed, Fri" */
export function formatDays(days) {
  const sorted = sortDays(days);
  const key = sorted.join(',');
  if (key === '1,2,3,4,5') return 'Weekdays';
  if (key === '6,0') return 'Weekends';
  if (sorted.length === 7) return 'Every day';
  if (sorted.length === 1) return `${DAYS.find((d) => d.value === sorted[0]).long}s`;
  return sorted.map((v) => DAYS.find((d) => d.value === v).short).join(', ');
}

function splitClock(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return { text: m ? `${hour}:${String(m).padStart(2, '0')}` : String(hour), period };
}

/** "6–8 PM", "6:30–8 PM" or "11 AM–1 PM" */
export function formatTimeRange(start, end) {
  const s = splitClock(start);
  const e = splitClock(end);
  if (s.period === e.period) return `${s.text}–${e.text} ${e.period}`;
  return `${s.text} ${s.period}–${e.text} ${e.period}`;
}

/** "Weekdays 6–8 PM" */
export function formatSlot(slot) {
  return `${formatDays(slot.days)} ${formatTimeRange(slot.start, slot.end)}`;
}

export function slotKey(slot) {
  return `${sortDays(slot.days).join(',')}|${slot.start}|${slot.end}`;
}

/** Returns an error message, or null when the slot is valid. */
export function validateSlot(slot) {
  if (!slot.days || slot.days.length === 0) return 'Pick at least one day.';
  if (!slot.start || !slot.end) return 'Pick a start and end time.';
  if (slot.end <= slot.start) return 'End time must be after the start time.';
  return null;
}

export function normalizeSlot(slot) {
  return { days: sortDays(slot.days), start: slot.start, end: slot.end };
}
