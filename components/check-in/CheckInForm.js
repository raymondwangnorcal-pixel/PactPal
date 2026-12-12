'use client';

// The editable check-in. Owns the form state, validation and the submit
// request, and reports "has unsaved changes" up so the screen can ask before
// leaving. Follows the same pattern as create-pact/PactForm.

import { forwardRef, useCallback, useEffect, useImperativeHandle, useReducer, useRef, useState } from 'react';
import { withTimeout } from '@/lib/api';
import {
  ATTENDANCE_OPTIONS,
  LIMITS,
  checkInReducer,
  createInitialState,
  isDirty,
  tasksSummary,
  toPayload,
  validateCheckIn,
  validatePhoto,
  validateTaskTitle,
} from '@/lib/checkin/form';
import Toast from '@/components/ui/Toast';
import { Card, FieldError, RadioGroup } from '@/components/ui/controls';
import { AlertIcon, CameraIcon, CloseIcon } from '@/components/ui/icons';

const SUBMIT_TIMEOUT_MS = 15000;

const NOTE_PLACEHOLDER = {
  yes: (first) => `How did it go? Anything to share with ${first}?`,
  partly: (first) => `What did you get to? Anything to share with ${first}?`,
  no: (first) => `What got in the way? ${first} will see this.`,
};

const CheckInForm = forwardRef(function CheckInForm({ api, context, onDirtyChange, onSubmitted, onRequestBreak }, ref) {
  const [state, dispatch] = useReducer(checkInReducer, context, createInitialState);
  const initialRef = useRef(state);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submit, setSubmit] = useState({ status: 'idle', message: null }); // idle | sending | failed
  const [toast, setToast] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const bannerRef = useRef(null);
  const sendingRef = useRef(false);

  const first = context.partner.displayName.split(' ')[0];
  const errors = submitAttempted ? validateCheckIn(state) : {};
  const sending = submit.status === 'sending';

  useEffect(() => {
    onDirtyChange(isDirty(state, initialRef.current));
  }, [state, onDirtyChange]);

  useEffect(() => {
    if (submit.status === 'failed') bannerRef.current?.focus();
  }, [submit]);

  const dismissToast = useCallback(() => setToast(null), []);

  const send = useCallback(async (kind) => {
    if (sendingRef.current) return; // ignore double taps
    sendingRef.current = true;
    setSubmit({ status: 'sending', message: null });
    setAnnouncement(kind === 'planned_break' ? 'Marking a planned break…' : 'Submitting your check-in…');
    try {
      const checkIn = await withTimeout(
        api.submitCheckIn(toPayload(state, context, kind)),
        SUBMIT_TIMEOUT_MS,
        "Couldn't submit. It's taking too long. Check your connection and try again.",
      );
      setAnnouncement('');
      onSubmitted(checkIn);
    } catch (error) {
      setSubmit({ status: 'failed', message: error.userMessage ?? "Couldn't submit your check-in. Try again." });
      setAnnouncement('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      sendingRef.current = false;
    }
  }, [api, context, state, onSubmitted]);

  // The screen owns the "planned break" dialog and calls this when it's confirmed.
  useImperativeHandle(ref, () => ({ submitBreak: () => send('planned_break') }), [send]);

  function handleSubmit(event) {
    event.preventDefault();
    setSubmitAttempted(true);
    if (Object.keys(validateCheckIn(state)).length > 0) {
      setAnnouncement('Choose whether you attended before you submit.');
      const group = document.getElementById('attendance-group');
      group?.querySelector('input')?.focus();
      group?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    send('attended');
  }

  function removeTask(task) {
    const index = state.tasks.findIndex((t) => t.id === task.id);
    dispatch({ type: 'removeTask', id: task.id });
    setToast({
      message: 'Task removed.',
      actionLabel: 'Undo',
      onAction: () => dispatch({ type: 'restoreTask', task, index }),
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={sending}>
      {submit.status === 'failed' && (
        <div className="banner banner-error" role="alert" tabIndex={-1} ref={bannerRef}>
          <AlertIcon />
          <span>{submit.message} Your answers are still here.</span>
        </div>
      )}

      {/* A disabled fieldset locks every control while the request is in flight. */}
      <fieldset className="form-body" disabled={sending}>
        <Card>
          <RadioGroup
            legend="Did you attend?"
            name="attendance"
            options={ATTENDANCE_OPTIONS}
            value={state.attendance}
            onChange={(value) => dispatch({ type: 'setAttendance', value })}
            error={errors.attendance}
            errorId="attendance-error"
            groupId="attendance-group"
          />
        </Card>

        <TasksCard
          tasks={state.tasks}
          milestone={context.milestone}
          dispatch={dispatch}
          onRemove={removeTask}
        />

        <NoteCard
          state={state}
          dispatch={dispatch}
          placeholder={(NOTE_PLACEHOLDER[state.attendance] ?? NOTE_PLACEHOLDER.yes)(first)}
          partnerFirst={first}
          photosEnabled={api.mode === 'demo'}
        />
      </fieldset>

      <div className="send-area">
        <button type="submit" className="button button-primary button-block" disabled={sending}>
          {sending ? (
            <>
              <span className="spinner" aria-hidden="true" /> Submitting…
            </>
          ) : (
            'Submit check-in'
          )}
        </button>
        <p className="send-note">
          Need a break this week?{' '}
          <button type="button" className="link-button" onClick={onRequestBreak} disabled={sending}>
            Mark a planned break
          </button>
        </p>
      </div>

      <p className="visually-hidden" role="status" aria-live="polite">{announcement}</p>
      <Toast toast={toast} onDismiss={dismissToast} />
    </form>
  );
});

export default CheckInForm;

function TasksCard({ tasks, milestone, dispatch, onRemove }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const addRef = useRef(null);
  const full = tasks.length >= LIMITS.tasks;

  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  function close() {
    setAdding(false);
    setDraft('');
    setError(null);
    requestAnimationFrame(() => addRef.current?.focus());
  }

  function add() {
    const problem = validateTaskTitle(draft, tasks);
    if (problem) {
      setError(problem);
      inputRef.current?.focus();
      return;
    }
    dispatch({ type: 'addTask', title: draft });
    setDraft('');
    setError(null);
    inputRef.current?.focus(); // stay open so several tasks can be added in a row
  }

  return (
    <Card title="Tasks for this session" titleId="tasks-title" aside={tasksSummary(tasks)}>
      {milestone && <p className="milestone-line">This week&apos;s milestone: {milestone}</p>}

      {tasks.length === 0 ? (
        <p className="notice">No tasks for this session yet. Add what you worked on.</p>
      ) : (
        <ul className="task-list">
          {tasks.map((task) => (
            <li key={task.id} className={`task-row${task.done ? ' is-done' : ''}`}>
              <label className="task-label">
                <input
                  type="checkbox"
                  className="task-check"
                  checked={task.done}
                  onChange={() => dispatch({ type: 'toggleTask', id: task.id })}
                />
                <span className="task-title">{task.title}</span>
              </label>
              {task.added && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Remove task: ${task.title}`}
                  onClick={() => onRemove(task)}
                >
                  <CloseIcon />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <div className="inline-form">
          <label className="field">
            <span className="field-label">New task</span>
            <input
              ref={inputRef}
              className="input"
              value={draft}
              maxLength={LIMITS.task}
              placeholder="e.g. Redo problem 7"
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={error ? 'task-error' : undefined}
              onChange={(event) => {
                setDraft(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault(); // don't submit the whole check-in
                  add();
                }
                if (event.key === 'Escape') close();
              }}
            />
            <FieldError id="task-error" message={error} />
          </label>
          <div className="inline-actions">
            <button type="button" className="button button-primary button-small" onClick={add}>Add</button>
            <button type="button" className="button button-outline button-small" onClick={close}>Done</button>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            ref={addRef}
            className="add-button"
            disabled={full}
            onClick={() => setAdding(true)}
          >
            + Add task
          </button>
          {full && <p className="helper">A session can have up to {LIMITS.tasks} tasks.</p>}
        </>
      )}
    </Card>
  );
}

function NoteCard({ state, dispatch, placeholder, partnerFirst, photosEnabled }) {
  const fileRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [photoError, setPhotoError] = useState(null);

  // Release the preview image when it is replaced or the form goes away.
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function pick(event) {
    const file = event.target.files?.[0];
    event.target.value = ''; // picking the same file again should still fire
    if (!file) return;
    const problem = validatePhoto(file);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    setPhotoError(null);
    setPreviewUrl(URL.createObjectURL(file));
    dispatch({ type: 'setPhoto', photo: { name: file.name, size: file.size, type: file.type } });
  }

  function removePhoto() {
    setPreviewUrl(null);
    dispatch({ type: 'setPhoto', photo: null });
    requestAnimationFrame(() => fileRef.current?.focus());
  }

  return (
    <Card title="Note or photo" titleId="note-title" aside="Optional">
      <div className="field">
        <textarea
          className="input note-input"
          rows={4}
          value={state.note}
          maxLength={LIMITS.note}
          placeholder={placeholder}
          aria-labelledby="note-title"
          aria-describedby="note-count"
          onChange={(event) => dispatch({ type: 'setNote', value: event.target.value })}
        />
        <p id="note-count" className="helper note-count">{state.note.length}/{LIMITS.note}</p>
      </div>

      {state.photo ? (
        <div className="photo-preview">
          {/* A local preview only; next/image can't load blob URLs. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {previewUrl && <img src={previewUrl} alt="Photo you added" />}
          <span className="photo-name">{state.photo.name}</span>
          <button type="button" className="icon-button" aria-label="Remove photo" onClick={removePhoto}>
            <CloseIcon />
          </button>
        </div>
      ) : !photosEnabled ? (
        // No file storage on the live backend yet, so don't accept a photo we would drop.
        <button type="button" className="add-button" disabled aria-describedby="photo-note">
          <CameraIcon /> Add photo
        </button>
      ) : (
        <label className="add-button photo-button">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="visually-hidden"
            aria-describedby={photoError ? 'photo-error' : undefined}
            onChange={pick}
          />
          <CameraIcon /> Add photo
        </label>
      )}
      <FieldError id="photo-error" message={photoError} />

      <p className="helper" id="photo-note">
        {photosEnabled
          ? `${partnerFirst} will see your attendance, tasks, note and photo.`
          : `Photos aren't available yet. ${partnerFirst} will see your attendance, tasks and note.`}
      </p>
    </Card>
  );
}
