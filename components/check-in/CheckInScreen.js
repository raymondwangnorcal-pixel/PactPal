'use client';

// Check-in screen. Handles the parts around the form: loading the session
// that is due, the load error and "nothing due" states, the "Discard this
// check-in?" and "planned break" dialogs, and the submitted confirmation.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { getApi } from '@/lib/api';
import { describeCheckIn, formatClock } from '@/lib/checkin/form';
import { formatShortDate, todayString } from '@/lib/pact/dates';
import BottomNav from '@/components/ui/BottomNav';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { AlertIcon, CalendarIcon, CheckCircleIcon, ClockIcon } from '@/components/ui/icons';
import CheckInForm from './CheckInForm';

export default function CheckInScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const api = useMemo(() => getApi(searchParams), [searchParams]);
  const [today] = useState(() => todayString());

  const [load, setLoad] = useState({ status: 'loading' }); // loading | ready | error | auth
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [submitted, setSubmitted] = useState(null); // the saved check-in
  const [formKey, setFormKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [dialog, setDialog] = useState(null); // { type: 'leave', target } | { type: 'break' }
  const [undo, setUndo] = useState({ status: 'idle' }); // idle | working | failed
  const headingRef = useRef(null);
  const formRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: 'loading' });
    api.loadCheckInContext(today)
      .then((context) => {
        if (cancelled) return;
        setLoad({ status: 'ready', context });
        setSubmitted(context.myCheckIn ?? null);
      })
      .catch((error) => {
        if (cancelled) return;
        setLoad({
          status: error.kind === 'auth' ? 'auth' : 'error',
          message: error.userMessage ?? "Couldn't load your check-in.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [api, today, loadAttempt]);

  // Browser refresh or tab close with unsaved work: let the browser ask.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const handleDirtyChange = useCallback((value) => setDirty(value), []);

  const handleSubmitted = useCallback((checkIn) => {
    setDirty(false);
    setSubmitted(checkIn);
    setUndo({ status: 'idle' });
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => headingRef.current?.focus());
  }, []);

  function requestLeave(href, event) {
    if (!dirty) return; // the tab link navigates by itself
    event.preventDefault();
    setDialog({ type: 'leave', target: href });
  }

  async function undoCheckIn() {
    setUndo({ status: 'working' });
    try {
      await api.undoCheckIn(context.session.id);
      setSubmitted(null);
      setFormKey((k) => k + 1);
      setUndo({ status: 'idle' });
      window.scrollTo({ top: 0 });
    } catch (error) {
      setUndo({ status: 'failed', message: error.userMessage ?? "Couldn't undo your check-in. Try again." });
    }
  }

  const context = load.status === 'ready' ? load.context : null;
  const session = context?.session ?? null;
  const first = context?.partner?.displayName.split(' ')[0];

  const dialogProps = dialog?.type === 'break'
    ? {
        title: 'Mark a planned break?',
        body: `${first} will see this session as a planned break, not a missed one. Your tasks stay on the list for next time.`,
        confirmLabel: 'Mark as break',
        cancelLabel: 'Keep checking in',
      }
    : {
        title: 'Discard this check-in?',
        body: "You've started filling this in. If you leave now, your answers won't be saved.",
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
      };

  return (
    <div className="screen">
      <header className="screen-header">
        <div>
          <h1 className="screen-title" ref={headingRef} tabIndex={-1}>
            {submitted ? 'Checked in' : 'Check in'}
          </h1>
          {context?.pact && (
            <p className="screen-subtitle">
              {context.pact.name} • Week {context.pact.week} of {context.pact.lengthWeeks}
            </p>
          )}
        </div>
      </header>

      {api.mode === 'demo' && (
        <p className="demo-pill">Demo mode: sample data, saved only in this browser.</p>
      )}

      <main>
        {load.status === 'loading' && <LoadingSkeleton />}

        {load.status === 'error' && (
          <div className="card state-card" role="alert">
            <AlertIcon size={32} />
            <h2 className="card-title">{load.message}</h2>
            <p className="helper">We need today&apos;s session and tasks before you can check in.</p>
            <button type="button" className="button button-primary" onClick={() => setLoadAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        )}

        {load.status === 'auth' && (
          <div className="card state-card">
            <h2 className="card-title">Sign in to check in</h2>
            <p className="helper">Your check-in is shared with your partner, so we need to know who you are.</p>
            <Link className="button button-primary" href="/login?next=/check-in">Sign in</Link>
          </div>
        )}

        {context && !context.pact && (
          <div className="card state-card state-neutral">
            <CalendarIcon size={32} />
            <h2 className="card-title">No active Pact yet</h2>
            <p className="helper">Check-ins start once you and a partner have a Pact under way.</p>
            <Link className="button button-primary" href="/pacts/new">Create a Pact</Link>
          </div>
        )}

        {context?.pact && !session && (
          <div className="card state-card state-neutral">
            <CalendarIcon size={32} />
            <h2 className="card-title">Nothing to check in for yet</h2>
            <p className="helper">
              {context.nextSession
                ? `Your next session is ${context.nextSession}. Check-in opens when it starts.`
                : 'Check-in opens when your next session starts.'}
            </p>
            <Link className="button button-primary" href="/">Go to Home</Link>
            <Link className="button button-quiet" href="/pacts/new">Create a Pact</Link>
          </div>
        )}

        {session && (
          <SessionCard
            session={session}
            isToday={session.date === today}
            partner={context.partner}
            partnerCheckIn={context.partnerCheckIn}
            done={Boolean(submitted)}
            isBreak={submitted?.kind === 'planned_break'}
          />
        )}

        {session && !submitted && (
          <CheckInForm
            key={formKey}
            ref={formRef}
            api={api}
            context={context}
            onDirtyChange={handleDirtyChange}
            onSubmitted={handleSubmitted}
            onRequestBreak={() => setDialog({ type: 'break' })}
          />
        )}

        {session && submitted && (
          <div className="card state-card state-success" role="status">
            <CheckCircleIcon size={36} />
            <h2 className="card-title">
              {submitted.kind === 'planned_break' ? 'Planned break marked' : `${first} can see your check-in`}
            </h2>
            <ul className="summary-list">
              {describeCheckIn(submitted).map((line) => <li key={line}>{line}</li>)}
            </ul>
            <p className="helper">Submitted at {formatClock(submitted.created_at)}.</p>
            {undo.status === 'failed' && <p className="field-error" role="alert">{undo.message}</p>}
            <Link className="button button-primary button-block" href="/">Go to Home</Link>
            <Link className="button button-outline button-block" href="/chat">Message {first}</Link>
            <button
              type="button"
              className="button button-quiet"
              onClick={undoCheckIn}
              disabled={undo.status === 'working'}
            >
              {undo.status === 'working' ? 'Undoing…' : 'Undo and edit'}
            </button>
          </div>
        )}
      </main>

      <BottomNav active="check-in" onNavigate={requestLeave} />

      <ConfirmDialog
        open={dialog !== null}
        {...dialogProps}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          const current = dialog;
          setDialog(null);
          if (current.type === 'break') {
            formRef.current?.submitBreak();
          } else {
            setDirty(false);
            router.push(current.target);
          }
        }}
      />
    </div>
  );
}

function SessionCard({ session, isToday, partner, partnerCheckIn, done, isBreak }) {
  const first = partner.displayName.split(' ')[0];
  const badge = isBreak ? 'Planned break' : done ? 'Checked in' : 'Due now';
  let partnerText = `${first} hasn't checked in yet`;
  if (partnerCheckIn?.kind === 'planned_break') partnerText = `${partner.displayName} marked a planned break`;
  else if (partnerCheckIn) partnerText = `${partner.displayName} checked in at ${formatClock(partnerCheckIn.at)}`;
  return (
    <section className="card" aria-labelledby="session-title">
      <div className="card-header">
        <h2 id="session-title" className="card-title">{isToday ? "Today's session" : 'Latest session'}</h2>
        <span className={`badge${done ? ' badge-done' : ''}`}>{badge}</span>
      </div>
      <p className="helper">
        {formatShortDate(session.date)} • {session.timeLabel} • {session.location}
      </p>
      <div className={`partner-status${partnerCheckIn ? ' is-in' : ''}`}>
        <span className="avatar" aria-hidden="true">{partner.displayName[0]}</span>
        <span className="partner-status-text">{partnerText}</span>
        {partnerCheckIn ? <CheckCircleIcon /> : <ClockIcon />}
      </div>
    </section>
  );
}

function LoadingSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="visually-hidden">Loading your check-in…</p>
      {[128, 96, 230, 200].map((height, i) => (
        <div key={i} className="card skeleton" style={{ height }} aria-hidden="true">
          <span className="skeleton-line" style={{ width: '45%' }} />
          <span className="skeleton-line" style={{ width: '90%', height: 40 }} />
        </div>
      ))}
    </div>
  );
}
