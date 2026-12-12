'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import AddTimeForm from '@/components/ui/AddTimeForm';
import BottomNav from '@/components/ui/BottomNav';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { AddButton, Card, CheckChip, PressureSlider, RadioGroup } from '@/components/ui/controls';
import { getApi, withTimeout } from '@/lib/api';
import { CHECKIN_OPTIONS, PRESSURE_OPTIONS } from '@/lib/pact/form';
import { formatSlot, slotKey } from '@/lib/pact/times';
import {
  addProfileGoal, addProfileTime, DEFAULT_GOALS, GOAL_LIMIT, PARTNER_OPTIONS,
  profileChanged, profilePreferences, STUDY_OPTIONS,
} from '@/lib/profile/model';

const loadError = "Couldn't load your profile. Try again.";
const saveError = "Couldn't save. Try again.";
const PRESSURE = PRESSURE_OPTIONS.map((option, index) => ({
  ...option,
  detail: [
    'I prefer an occasional reminder and room to work at my own pace.',
    'I prefer reminders and encouragement over strict deadlines.',
    'I prefer reminders and a follow-up when I miss a check-in.',
  ][index],
}));

export function ProfileShell({
  children = null, loading = false, save = null, saving = false, onNavigate = undefined,
  forceDemo = false, demo = false, status = null,
}) {
  return (
    <div className="screen dashboard-screen profile-screen">
      <header className="dashboard-header profile-header">
        <div className="dashboard-heading">
          <h1>Profile</h1>
          <p>Your goals. Your pace.{demo && <span className="dashboard-mode"> • Demo</span>}</p>
        </div>
        {save && <button className="button button-primary profile-save" type="button" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>}
      </header>
      <main className="profile-content">
        {loading && <p className="card state-card dashboard-feedback" role="status">Loading your profile…</p>}
        {saving && <p className="visually-hidden" role="status">Saving profile…</p>}
        {status?.type === 'success' && (
          <p className="profile-banner profile-success" role="status">
            <Image src="/profile/saved.svg" width={22} height={22} alt="" unoptimized />
            Profile saved.
          </p>
        )}
        {status?.type === 'error' && <p className="profile-banner profile-error" role="alert">{status.message}</p>}
        {children}
      </main>
      <BottomNav active="profile" iconFolder="/profile" demo={forceDemo} onNavigate={onNavigate} />
    </div>
  );
}

export default function ProfileScreen() {
  const params = useSearchParams();
  const api = useMemo(() => getApi(params), [params]);
  /** @type {{ type: 'loading' | 'ready' | 'error' | 'auth', profile?: Awaited<ReturnType<ReturnType<typeof getApi>['loadProfile']>>, message?: string }} */
  const initialResult = { type: 'loading' };
  const [result, setResult] = useState(initialResult);
  const [attempt, setAttempt] = useState(0);
  const forceDemo = params.get('demo') === '1';

  useEffect(() => {
    let current = true;
    withTimeout(api.loadProfile(), 15_000, loadError).then(
      (profile) => { if (current) setResult({ type: 'ready', profile }); },
      (error) => {
        if (current) setResult({ type: error.kind === 'auth' ? 'auth' : 'error', message: error.userMessage ?? loadError });
      },
    );
    return () => { current = false; };
  }, [api, attempt]);

  if (result.type === 'ready') {
    return <ProfileEditor key={result.profile.id} api={api} profile={result.profile} forceDemo={forceDemo} />;
  }
  return (
    <ProfileShell loading={result.type === 'loading'} forceDemo={forceDemo} demo={api.mode === 'demo'}>
      {result.type === 'auth' && (
        <div className="card state-card">
          <h2 className="card-title">Sign in to view your profile</h2>
          <Link className="button button-primary" href="/login?next=/profile">Sign in</Link>
        </div>
      )}
      {result.type === 'error' && (
        <div className="card state-card">
          <p role="alert">{result.message}</p>
          <button className="button button-primary" type="button" onClick={() => {
            setResult({ type: 'loading' });
            setAttempt((count) => count + 1);
          }}>Try again</button>
        </div>
      )}
    </ProfileShell>
  );
}

function ProfileEditor({ api, profile, forceDemo }) {
  const router = useRouter();
  const [saved, setSaved] = useState(() => profilePreferences(profile));
  const [draft, setDraft] = useState(saved);
  const [goalOptions, setGoalOptions] = useState(() => [...new Set([...DEFAULT_GOALS, ...profile.goals])]);
  const [goalInput, setGoalInput] = useState(null);
  const [goalError, setGoalError] = useState(null);
  const [timeOpen, setTimeOpen] = useState(false);
  const [pendingLink, setPendingLink] = useState(null);
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const goalField = useRef(null);
  const goalButton = useRef(null);
  const dirty = profileChanged(draft, saved) || Boolean(goalInput?.trim()) || timeOpen;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function edit(field, value) {
    setStatus(null);
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function closeGoal() {
    setGoalInput(null);
    setGoalError(null);
    requestAnimationFrame(() => goalButton.current?.focus());
  }

  function readGoal() {
    const goal = addProfileGoal(goalOptions, goalInput ?? '');
    if (goal.error) {
      setGoalError(goal.error);
      requestAnimationFrame(() => goalField.current?.focus());
      return null;
    }
    const goals = [...new Set([...draft.goals, goal.goal])];
    if (!goalOptions.includes(goal.goal)) setGoalOptions([...goalOptions, goal.goal]);
    return goals;
  }

  function addGoal(event) {
    event.preventDefault();
    const goals = readGoal();
    if (!goals) return;
    edit('goals', goals);
    closeGoal();
  }

  async function save(destination) {
    if (savingRef.current) return;
    if (timeOpen) {
      setStatus({ type: 'error', message: 'Add or cancel the study time before saving.' });
      setPendingLink(null);
      window.scrollTo({ top: 0 });
      return;
    }
    let next = draft;
    if (goalInput !== null) {
      const goals = readGoal();
      if (!goals) {
        setPendingLink(null);
        return;
      }
      next = { ...draft, goals };
    }

    savingRef.current = true;
    setSaving(true);
    setStatus(null);
    try {
      const updated = await withTimeout(api.saveProfile(profile.id, next), 15_000, saveError);
      const preferences = profilePreferences(updated);
      setSaved(preferences);
      setDraft(preferences);
      setGoalInput(null);
      setGoalError(null);
      setPendingLink(null);
      setStatus({ type: 'success' });
      if (destination) router.push(destination);
      else window.scrollTo({ top: 0 });
    } catch (error) {
      setPendingLink(null);
      setStatus({ type: 'error', message: error.userMessage ?? saveError });
      window.scrollTo({ top: 0 });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function guard(href, event) {
    if (!dirty && !savingRef.current) return;
    event.preventDefault();
    if (!savingRef.current) setPendingLink(href);
  }

  return (
    <ProfileShell save={() => save()} saving={saving} status={status} onNavigate={guard} forceDemo={forceDemo} demo={api.mode === 'demo'}>
      <section className="card profile-identity" aria-label="Student identity">
        <span className="avatar" aria-hidden="true">{Array.from(profile.displayName.trim())[0]?.toUpperCase()}</span>
        <div>
          <h2>{profile.displayName}</h2>
          <p className="helper">{[profile.year, profile.major].filter(Boolean).join(' • ')}</p>
        </div>
      </section>

      <fieldset className="profile-fields" disabled={saving} aria-label="Profile preferences">
        <Card title="What are you working toward?" titleId="profile-goals" className="profile-card">
          <div className="chip-row" role="group" aria-label="Study goals">
            {goalOptions.map((goal) => (
              <CheckChip key={goal} label={goal} checked={draft.goals.includes(goal)} onChange={() => {
                edit('goals', draft.goals.includes(goal) ? draft.goals.filter((value) => value !== goal) : [...draft.goals, goal]);
              }} />
            ))}
          </div>
          {goalInput === null ? (
            <button className="add-button" type="button" ref={goalButton} onClick={() => {
              setGoalInput('');
              requestAnimationFrame(() => goalField.current?.focus());
            }}>+ Add goal</button>
          ) : (
            <form className="field profile-goal-entry" onSubmit={addGoal} noValidate>
              <label className="visually-hidden" htmlFor="new-profile-goal">New goal</label>
              <input className="input" id="new-profile-goal" ref={goalField} value={goalInput} placeholder="New goal"
                maxLength={GOAL_LIMIT} aria-invalid={Boolean(goalError)} aria-describedby={goalError ? 'new-profile-goal-error' : undefined}
                onChange={(event) => { setGoalInput(event.target.value); setGoalError(null); }} />
              {goalError && <p className="field-error" id="new-profile-goal-error" role="alert">{goalError}</p>}
              <div className="inline-actions">
                <button className="button button-small button-primary" type="submit">Add</button>
                <button className="button button-small button-quiet" type="button" onClick={closeGoal}>Cancel</button>
              </div>
            </form>
          )}
        </Card>

        <Card title="Matching preferences" titleId="profile-matching" className="profile-card">
          <RadioGroup legend="Partner type" name="profile-partner" options={PARTNER_OPTIONS} value={draft.partnerPreference} onChange={(value) => edit('partnerPreference', value)} />
          <fieldset className="field">
            <legend className="field-label">Preferred study times</legend>
            <div className="chip-row">
              {saved.preferredTimes.concat(draft.preferredTimes).filter((slot, index, all) => all.findIndex((time) => slotKey(time) === slotKey(slot)) === index).map((slot) => {
                const key = slotKey(slot);
                const enabled = draft.preferredTimes.some((time) => slotKey(time) === key);
                return <CheckChip key={key} label={formatSlot(slot)} checked={enabled} onChange={() => {
                  edit('preferredTimes', enabled ? draft.preferredTimes.filter((time) => slotKey(time) !== key) : addProfileTime(draft.preferredTimes, slot));
                }} />;
              })}
            </div>
          </fieldset>
          {timeOpen
            ? <AddTimeForm idPrefix="profile-time" onCancel={() => setTimeOpen(false)} onAdd={(slot) => {
              edit('preferredTimes', addProfileTime(draft.preferredTimes, slot));
              setTimeOpen(false);
            }} />
            : <AddButton onClick={() => setTimeOpen(true)}>Add time</AddButton>}
          <RadioGroup legend="Study format" name="profile-format" options={STUDY_OPTIONS} value={draft.studyFormat} onChange={(value) => edit('studyFormat', value)} />
        </Card>

        <Card title="Check-ins & pressure" titleId="profile-check-ins" className="profile-card">
          <RadioGroup legend="Check-in frequency" name="profile-check-in" options={CHECKIN_OPTIONS} value={draft.checkinFreq}
            onChange={(value) => edit('checkinFreq', value)} columns="1fr 1fr 1.65fr" />
          <PressureSlider labelId="profile-pressure" value={draft.pressure} options={PRESSURE} onChange={(value) => edit('pressure', value)} />
        </Card>
      </fieldset>
      <ConfirmDialog
        open={pendingLink !== null}
        className="profile-dialog"
        title="Unsaved changes"
        body="You have unsaved edits to your profile preferences."
        saveLabel="Save changes"
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        busy={saving}
        onSave={() => save(pendingLink)}
        onCancel={() => setPendingLink(null)}
        onConfirm={() => {
          const destination = pendingLink;
          setPendingLink(null);
          router.push(destination);
        }}
      />
    </ProfileShell>
  );
}
