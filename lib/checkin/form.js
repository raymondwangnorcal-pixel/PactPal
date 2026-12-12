// Check-in form state. Kept free of React so it can be unit tested.
// The screen loads a "context" (the session that is due, the partner and the
// tasks planned for it) and turns it into this editable state.

export const ATTENDANCE_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'partly', label: 'Partly' },
  { value: 'no', label: 'No' },
];

export const LIMITS = { task: 80, note: 280, tasks: 8, photoBytes: 5 * 1024 * 1024 };

let nextLocalId = 1;
const localId = () => `new-${nextLocalId++}`;

export function createInitialState(context) {
  return {
    attendance: null, // 'yes' | 'partly' | 'no'; the user has to choose
    tasks: context.tasks.map((task) => ({ ...task })),
    note: '',
    photo: null, // { name, size, type } of the picked file
  };
}

export function checkInReducer(state, action) {
  switch (action.type) {
    case 'setAttendance':
      return { ...state, attendance: action.value };
    case 'toggleTask':
      return {
        ...state,
        tasks: state.tasks.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t)),
      };
    case 'addTask': {
      const title = action.title.trim();
      if (!title || state.tasks.length >= LIMITS.tasks) return state;
      return { ...state, tasks: [...state.tasks, { id: localId(), title, done: false, added: true }] };
    }
    case 'removeTask':
      return { ...state, tasks: state.tasks.filter((t) => t.id !== action.id) };
    case 'restoreTask': {
      const tasks = [...state.tasks];
      tasks.splice(Math.min(action.index, tasks.length), 0, action.task);
      return { ...state, tasks };
    }
    case 'setNote':
      return { ...state, note: action.value.slice(0, LIMITS.note) };
    case 'setPhoto':
      return { ...state, photo: action.photo };
    default:
      return state;
  }
}

export function tasksDone(tasks) {
  return tasks.filter((t) => t.done).length;
}

/** "2 of 3 done", or null when the session has no tasks. */
export function tasksSummary(tasks) {
  if (tasks.length === 0) return null;
  return `${tasksDone(tasks)} of ${tasks.length} done`;
}

export function validateTaskTitle(title, tasks) {
  const text = title.trim();
  if (!text) return 'Type a task first.';
  if (tasks.length >= LIMITS.tasks) return `A session can have up to ${LIMITS.tasks} tasks.`;
  if (tasks.some((t) => t.title.toLowerCase() === text.toLowerCase())) return 'That task is already on the list.';
  return null;
}

export function validatePhoto(file) {
  if (!file.type?.startsWith('image/')) return 'Choose an image file (JPG, PNG or HEIC).';
  if (file.size > LIMITS.photoBytes) return 'That photo is over 5 MB. Choose a smaller one.';
  return null;
}

/** Returns { field: message } for everything that blocks submitting. */
export function validateCheckIn(state) {
  const errors = {};
  if (!state.attendance) errors.attendance = 'Choose whether you attended.';
  return errors;
}

export function isDirty(state, initial) {
  return state.attendance !== initial.attendance
    || state.note.trim() !== initial.note.trim()
    || (state.photo?.name ?? null) !== (initial.photo?.name ?? null)
    || JSON.stringify(state.tasks) !== JSON.stringify(initial.tasks);
}

/** The row the backend stores. `kind` is 'attended' or 'planned_break'. */
export function toPayload(state, context, kind = 'attended') {
  const isBreak = kind === 'planned_break';
  return {
    session_id: context.session.id,
    pact_id: context.pact.id,
    kind,
    attendance: isBreak ? null : state.attendance,
    tasks: isBreak ? [] : state.tasks.map(({ title, done }) => ({ title, done })),
    note: isBreak ? null : state.note.trim() || null,
    photo_name: isBreak ? null : state.photo?.name ?? null,
  };
}

const ATTENDANCE_TEXT = { yes: 'Attended', partly: 'Attended part of it', no: "Didn't attend" };

/** Lines for the "Checked in" confirmation and for a check-in loaded later. */
export function describeCheckIn(checkIn) {
  if (checkIn.kind === 'planned_break') return ['Planned break'];
  const lines = [ATTENDANCE_TEXT[checkIn.attendance]];
  const summary = tasksSummary(checkIn.tasks ?? []);
  if (summary) lines.push(`Tasks: ${summary}`);
  if (checkIn.note) lines.push(`Note: "${checkIn.note}"`);
  if (checkIn.photo_name) lines.push('Photo attached');
  return lines;
}

/** "8:05 PM" from an ISO timestamp, in the user's own time zone. */
export function formatClock(iso) {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}
