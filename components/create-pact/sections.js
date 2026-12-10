'use client';

// The six cards of Create a Pact, top to bottom in the order of the Figma
// frame. Each card gets `state`, `dispatch` and `errors` from PactForm.
// DOM ids follow `field-<errorKey>` so PactForm can focus the first error.

import { useState } from 'react';
import { AddButton, Card, CheckChip, FieldError, PressureSlider, RadioGroup, Stepper } from '@/components/ui/controls';
import AddTimeForm from '@/components/ui/AddTimeForm';
import { ChatIcon, CloseIcon, LinkIcon, UserCircleIcon } from '@/components/ui/icons';
import { formatDateRange, formatLongDate, isDateString, pactEndDate } from '@/lib/pact/dates';
import { formatSlot } from '@/lib/pact/times';
import {
  CHECKIN_OPTIONS,
  GOAL_MAX,
  LENGTH_OPTIONS,
  MILESTONE_MAX,
  NAME_MAX,
  PRESSURE_OPTIONS,
  SESSIONS_MAX,
  SESSIONS_MIN,
  nextOpenWeek,
  suggestedBreak,
  validateBreak,
} from '@/lib/pact/form';

export const fieldId = (key) => `field-${key}`;
const errorId = (key) => `error-${key}`;

function describedBy(errors, key, ...extra) {
  const ids = [...extra];
  if (errors[key]) ids.push(errorId(key));
  return ids.length ? ids.join(' ') : undefined;
}

/* ------------------------------------------------------------ What's this Pact for? */

export function GoalSection({ state, dispatch, errors }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState(null);

  function addGoal() {
    if (!draft.trim()) {
      setDraftError('Enter a goal.');
      return;
    }
    dispatch({ type: 'addGoal', goal: draft });
    setDraft('');
    setDraftError(null);
    setAdding(false);
  }

  return (
    <Card title="What's this Pact for?" titleId="goal-title">
      <div className="field">
        <label className="field-label" htmlFor={fieldId('name')}>Pact name</label>
        <input
          id={fieldId('name')}
          className="input"
          type="text"
          value={state.name}
          maxLength={NAME_MAX}
          placeholder="e.g., CS 101 Final Prep"
          autoComplete="off"
          aria-invalid={errors.name ? 'true' : undefined}
          aria-describedby={describedBy(errors, 'name', 'name-help')}
          onChange={(e) => dispatch({ type: 'set', field: 'name', value: e.target.value })}
        />
        <p id="name-help" className="helper helper-row">
          <span>Your partner sees this on Home, Chat and Check In.</span>
          <span aria-hidden="true">{state.name.length}/{NAME_MAX}</span>
        </p>
        <FieldError id={errorId('name')} message={errors.name} />
      </div>

      <RadioGroup
        legend="Goal type"
        name="goal-type"
        variant="chips"
        groupId={fieldId('goalType')}
        options={state.goalOptions.map((g) => ({ value: g, label: g }))}
        value={state.goalType}
        onChange={(value) => dispatch({ type: 'set', field: 'goalType', value })}
        error={errors.goalType}
        errorId={errorId('goalType')}
      />
      {adding ? (
        <div className="inline-form" role="group" aria-label="Add a goal">
          <label className="visually-hidden" htmlFor="new-goal">New goal</label>
          <input
            id="new-goal"
            className="input"
            type="text"
            value={draft}
            maxLength={GOAL_MAX}
            placeholder="New goal"
            autoFocus
            aria-invalid={draftError ? 'true' : undefined}
            aria-describedby={draftError ? 'new-goal-error' : undefined}
            onChange={(e) => { setDraft(e.target.value); setDraftError(null); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); addGoal(); }
              if (e.key === 'Escape') { setAdding(false); setDraftError(null); }
            }}
          />
          {draftError && <p id="new-goal-error" className="field-error">{draftError}</p>}
          <div className="inline-actions">
            <button type="button" className="button button-small button-primary" onClick={addGoal}>Add</button>
            <button type="button" className="button button-small button-quiet" onClick={() => { setAdding(false); setDraft(''); setDraftError(null); }}>Cancel</button>
          </div>
        </div>
      ) : (
        <AddButton onClick={() => setAdding(true)}>Add goal</AddButton>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------ Who's your partner? */

export function PartnerSection({ state, dispatch, errors, currentPartner }) {
  const [copyState, setCopyState] = useState('idle'); // idle | copied | failed
  const inviteLink = typeof window !== 'undefined'
    ? `${window.location.origin}/invite/${state.inviteToken}`
    : `/invite/${state.inviteToken}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopyState('copied');
      dispatch({ type: 'set', field: 'inviteLinkCopied', value: true });
    } catch {
      setCopyState('failed');
    }
  }

  const options = [];
  if (currentPartner) {
    options.push({
      value: 'current',
      avatar: <span className="avatar">{currentPartner.displayName[0]}</span>,
      title: currentPartner.displayName,
      detail: ['Current partner', currentPartner.year, currentPartner.major].filter(Boolean).join(' • '),
    });
  }
  options.push(
    {
      value: 'match',
      avatar: <span className="avatar avatar-icon"><UserCircleIcon size={20} /></span>,
      title: 'Find a new partner',
      detail: 'Match by shared goals and study times',
    },
    {
      value: 'invite',
      avatar: <span className="avatar avatar-icon"><ChatIcon size={18} /></span>,
      title: 'Invite a friend',
      detail: 'Send an invite link by text or email',
    },
  );

  return (
    <Card title="Who's your partner?" titleId="partner-title">
      <fieldset className="field" aria-labelledby="partner-title">
        {!currentPartner && (
          <p className="notice" id={fieldId('partner')} tabIndex={-1}>
            You don&apos;t have a current partner yet. Find a new one or invite a friend.
          </p>
        )}
        <div className="partner-options">
          {options.map((o) => {
            const checked = state.partnerMode === o.value;
            return (
              <label key={o.value} className={`partner-option${checked ? ' is-selected' : ''}`}>
                {o.avatar}
                <span className="partner-text">
                  <span className="partner-title">{o.title}</span>
                  <span className="partner-detail">{o.detail}</span>
                </span>
                <input
                  type="radio"
                  name="partner-mode"
                  className="radio"
                  value={o.value}
                  checked={checked}
                  onChange={() => dispatch({ type: 'set', field: 'partnerMode', value: o.value })}
                />
              </label>
            );
          })}
        </div>
        <FieldError id={errorId('partner')} message={errors.partner} />
      </fieldset>

      {state.partnerMode === 'match' && (
        <p className="helper">
          We&apos;ll look for someone with the same goal type and overlapping study times. They only see
          your name, year, major, goal type and study times. If nobody turns up in 48 hours, we&apos;ll
          suggest inviting a friend.
        </p>
      )}

      {state.partnerMode === 'invite' && (
        <div className="field">
          <label className="field-label" htmlFor={fieldId('inviteContact')}>Friend&apos;s email or phone</label>
          <input
            id={fieldId('inviteContact')}
            className="input"
            type="text"
            inputMode="email"
            autoComplete="off"
            maxLength={120}
            value={state.inviteContact}
            placeholder="name@columbia.edu or (212) 555-0123"
            aria-invalid={errors.inviteContact ? 'true' : undefined}
            aria-describedby={describedBy(errors, 'inviteContact')}
            onChange={(e) => dispatch({ type: 'set', field: 'inviteContact', value: e.target.value })}
          />
          <FieldError id={errorId('inviteContact')} message={errors.inviteContact} />
          <div className="invite-row">
            <button type="button" className="button button-small button-outline" onClick={copyLink}>
              <LinkIcon /> Copy invite link
            </button>
            <span className="helper" role="status">
              {copyState === 'copied' && 'Link copied. It works once you send the Pact.'}
              {copyState === 'failed' && "Couldn't copy. Add their email or phone instead."}
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------ How long? */

export function TimelineSection({ state, dispatch, errors, today }) {
  const [addingBreak, setAddingBreak] = useState(false);
  const [draft, setDraft] = useState({ start: '', end: '' });
  const [draftError, setDraftError] = useState(null);
  const hasStart = isDateString(state.startDate);
  const end = hasStart ? pactEndDate(state.startDate, state.lengthWeeks) : null;

  function openBreakForm() {
    setDraft(suggestedBreak(state));
    setDraftError(null);
    setAddingBreak(true);
  }

  function addBreak() {
    const message = validateBreak(draft, state);
    if (message) {
      setDraftError(message);
      return;
    }
    dispatch({ type: 'addBreak', start: draft.start, end: draft.end });
    setAddingBreak(false);
  }

  return (
    <Card title="How long?" titleId="timeline-title">
      <div className="field">
        <label className="field-label" htmlFor={fieldId('startDate')}>Start date</label>
        <input
          id={fieldId('startDate')}
          className="input"
          type="date"
          min={today}
          value={state.startDate}
          aria-invalid={errors.startDate ? 'true' : undefined}
          aria-describedby={describedBy(errors, 'startDate', 'start-date-text')}
          onChange={(e) => dispatch({ type: 'set', field: 'startDate', value: e.target.value })}
        />
        {hasStart && <p id="start-date-text" className="helper">{formatLongDate(state.startDate)}</p>}
        <FieldError id={errorId('startDate')} message={errors.startDate} />
      </div>

      <RadioGroup
        legend="Length"
        name="length"
        options={LENGTH_OPTIONS.map((w) => ({ value: w, label: `${w} weeks` }))}
        value={state.lengthWeeks}
        onChange={(value) => dispatch({ type: 'set', field: 'lengthWeeks', value })}
      />
      <p className="helper" aria-live="polite">
        {end ? `Ends ${formatLongDate(end)}` : 'Pick a start date to see when it ends.'}
      </p>

      {state.breaks.length > 0 && (
        <ul className="chip-row" aria-label="Planned breaks">
          {state.breaks.map((b) => (
            <li key={b.id}>
              <span className={`chip is-selected chip-removable${errors[`break-${b.id}`] ? ' has-error' : ''}`} id={fieldId(`break-${b.id}`)} tabIndex={-1}>
                Break: {formatDateRange(b.start, b.end)}
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={`Remove break ${formatDateRange(b.start, b.end)}`}
                  onClick={() => dispatch({ type: 'removeBreak', id: b.id })}
                >
                  <CloseIcon size={14} />
                </button>
              </span>
              <FieldError id={errorId(`break-${b.id}`)} message={errors[`break-${b.id}`]} />
            </li>
          ))}
        </ul>
      )}

      {addingBreak ? (
        <div className="inline-form" role="group" aria-label="Add a planned break">
          <div className="time-row">
            <label className="field">
              <span className="field-label">First day off</span>
              <input
                type="date"
                className="input"
                min={state.startDate}
                max={end ?? undefined}
                value={draft.start}
                onChange={(e) => { setDraft((d) => ({ ...d, start: e.target.value })); setDraftError(null); }}
              />
            </label>
            <label className="field">
              <span className="field-label">Last day off</span>
              <input
                type="date"
                className="input"
                min={draft.start || state.startDate}
                max={end ?? undefined}
                value={draft.end}
                onChange={(e) => { setDraft((d) => ({ ...d, end: e.target.value })); setDraftError(null); }}
              />
            </label>
          </div>
          <p className="helper">During a break you won&apos;t get check-in reminders, and nothing is flagged as missed.</p>
          {draftError && <p className="field-error" role="alert">{draftError}</p>}
          <div className="inline-actions">
            <button type="button" className="button button-small button-primary" onClick={addBreak}>Add</button>
            <button type="button" className="button button-small button-quiet" onClick={() => setAddingBreak(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <AddButton onClick={openBreakForm} disabled={!hasStart}>Add planned break</AddButton>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------ Milestones */

export function MilestonesSection({ state, dispatch, errors, onRemove }) {
  const openWeek = nextOpenWeek(state);
  const usedWeeks = new Set(state.milestones.map((m) => m.week));
  const weekCount = Math.max(state.lengthWeeks, ...state.milestones.map((m) => m.week));

  return (
    <Card title="Milestones" aside="Optional" titleId="milestones-title">
      {state.milestones.length === 0 && (
        <p className="helper">Give a week a concrete target. It shows up on Home and Check In for both of you.</p>
      )}
      <ul className="milestone-list">
        {state.milestones.map((m) => {
          const key = `milestone-${m.id}`;
          const outOfRange = m.week > state.lengthWeeks;
          return (
            <li key={m.id}>
              <div className={`milestone-row${errors[key] ? ' has-error' : ''}`}>
                <label className="visually-hidden" htmlFor={`${key}-week`}>Week</label>
                <select
                  id={`${key}-week`}
                  className="milestone-week"
                  value={m.week}
                  onChange={(e) => dispatch({ type: 'updateMilestone', id: m.id, changes: { week: Number(e.target.value) } })}
                >
                  {Array.from({ length: weekCount }, (_, i) => i + 1).map((week) => (
                    <option
                      key={week}
                      value={week}
                      disabled={(week !== m.week && usedWeeks.has(week)) || (week > state.lengthWeeks && week !== m.week)}
                    >
                      Week {week}{week > state.lengthWeeks ? ' (after end)' : ''}
                    </option>
                  ))}
                </select>
                <label className="visually-hidden" htmlFor={fieldId(key)}>What you want done by week {m.week}</label>
                <input
                  id={fieldId(key)}
                  className="milestone-title"
                  type="text"
                  value={m.title}
                  maxLength={MILESTONE_MAX}
                  placeholder="What do you want done?"
                  aria-invalid={errors[key] || outOfRange ? 'true' : undefined}
                  aria-describedby={describedBy(errors, key)}
                  onChange={(e) => dispatch({ type: 'updateMilestone', id: m.id, changes: { title: e.target.value } })}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Remove week ${m.week} milestone`}
                  onClick={() => onRemove(m)}
                >
                  <CloseIcon />
                </button>
              </div>
              <FieldError id={errorId(key)} message={errors[key]} />
            </li>
          );
        })}
      </ul>
      {openWeek === null ? (
        <p className="helper">Every week already has a milestone.</p>
      ) : (
        <AddButton onClick={() => dispatch({ type: 'addMilestone' })}>Add milestone</AddButton>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------ When will you study together? */

export function ScheduleSection({ state, dispatch, errors }) {
  const [addingTime, setAddingTime] = useState(false);

  return (
    <Card title="When will you study together?" titleId="schedule-title">
      <Stepper
        label="Sessions per week"
        labelId="sessions-label"
        value={state.sessionsPerWeek}
        min={SESSIONS_MIN}
        max={SESSIONS_MAX}
        format={(v) => `${v} per week`}
        onChange={(value) => dispatch({ type: 'setSessions', value })}
      />

      <fieldset
        className="field"
        aria-invalid={errors.times ? 'true' : undefined}
        aria-describedby={describedBy(errors, 'times', 'times-help')}
      >
        <legend className="field-label">Times</legend>
        <p id="times-help" className="helper">From your Profile. Tap to turn a time on or off.</p>
        <div className="chip-row" id={fieldId('times')} tabIndex={-1}>
          {state.times.map((t) => (
            <CheckChip
              key={t.id}
              label={formatSlot(t)}
              checked={t.selected}
              onChange={() => dispatch({ type: 'toggleTime', id: t.id })}
            />
          ))}
        </div>
        <FieldError id={errorId('times')} message={errors.times} />
      </fieldset>
      {addingTime ? (
        <AddTimeForm
          onAdd={(slot) => { dispatch({ type: 'addTime', slot }); setAddingTime(false); }}
          onCancel={() => setAddingTime(false)}
        />
      ) : (
        <AddButton onClick={() => setAddingTime(true)}>Add time</AddButton>
      )}

      <RadioGroup
        legend="Where"
        name="location-type"
        groupId={fieldId('locationType')}
        options={[{ value: 'in_person', label: 'In person' }, { value: 'virtual', label: 'Virtual' }]}
        value={state.locationType}
        onChange={(value) => dispatch({ type: 'set', field: 'locationType', value })}
        error={errors.locationType}
        errorId={errorId('locationType')}
      />
      {state.locationType === 'in_person' && (
        <div className="field">
          <label className="field-label" htmlFor="location-text">Location <span className="optional">Optional</span></label>
          <input
            id="location-text"
            className="input"
            type="text"
            maxLength={120}
            value={state.locationText}
            placeholder="e.g., Butler Library, 2nd floor"
            onChange={(e) => dispatch({ type: 'set', field: 'locationText', value: e.target.value })}
          />
        </div>
      )}
      {state.locationType === 'virtual' && (
        <p className="helper">Either of you can drop a meeting link in Chat later.</p>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------ Check-ins & pressure */

export function CheckinSection({ state, dispatch }) {
  const freq = CHECKIN_OPTIONS.find((o) => o.value === state.checkinFreq);
  return (
    <Card title="Check-ins & pressure" titleId="checkin-title">
      <RadioGroup
        legend="Check-in frequency"
        name="checkin-freq"
        columns="1fr 1fr 1.6fr"
        options={CHECKIN_OPTIONS}
        value={state.checkinFreq}
        onChange={(value) => dispatch({ type: 'set', field: 'checkinFreq', value })}
      />
      {freq && <p className="helper">{freq.detail}</p>}
      <PressureSlider
        labelId="pressure-label"
        options={PRESSURE_OPTIONS}
        value={state.pressure}
        onChange={(value) => dispatch({ type: 'set', field: 'pressure', value })}
      />
      <p className="helper">Defaults come from your Profile. Changes here apply to this Pact only.</p>
    </Card>
  );
}
