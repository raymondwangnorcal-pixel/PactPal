'use client';

// Create a Pact screen. Handles the parts around the form: loading the
// Profile defaults and current partner, the load error and sign-in states,
// the "Discard this Pact?" check when leaving, and the sent confirmation.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { getApi } from '@/lib/api';
import { todayString } from '@/lib/pact/dates';
import BottomNav from '@/components/ui/BottomNav';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { AlertIcon, CheckCircleIcon } from '@/components/ui/icons';
import PactForm from './PactForm';

export default function CreatePactScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const api = useMemo(() => getApi(searchParams), [searchParams]);
  const [today] = useState(() => todayString());

  const [load, setLoad] = useState({ status: 'loading' }); // loading | ready | error | auth
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [sent, setSent] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [pendingLeave, setPendingLeave] = useState(null); // href, or 'back'
  const headingRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: 'loading' });
    api.loadCreatePactContext()
      .then((context) => {
        if (!cancelled) setLoad({ status: 'ready', context });
      })
      .catch((error) => {
        if (cancelled) return;
        setLoad({
          status: error.kind === 'auth' ? 'auth' : 'error',
          message: error.userMessage ?? "Couldn't load your Pact settings.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [api, loadAttempt]);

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

  function leave(target) {
    if (target === 'back') {
      if (window.history.length > 1) router.back();
      else router.push('/');
    } else {
      router.push(target);
    }
  }

  function requestLeave(target, event) {
    if (!dirty) {
      if (!event) leave(target);
      return; // a tab link navigates by itself
    }
    event?.preventDefault();
    setPendingLeave(target);
  }

  function handleSent(result) {
    setDirty(false);
    setSent(result);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function startOver() {
    setSent(null);
    setFormKey((k) => k + 1);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="screen">
      <header className="screen-header">
        <div>
          <h1 className="screen-title" ref={headingRef} tabIndex={-1}>
            {sent ? 'Pact sent' : 'Create a Pact'}
          </h1>
          {!sent && <p className="screen-subtitle">Set a goal, a partner and a plan.</p>}
        </div>
        {!sent && (
          <button type="button" className="button button-pill" onClick={() => requestLeave('back')}>
            Cancel
          </button>
        )}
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
            <p className="helper">Your Profile defaults and partner fill in this form, so we need them first.</p>
            <button type="button" className="button button-primary" onClick={() => setLoadAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        )}

        {load.status === 'auth' && (
          <div className="card state-card">
            <h2 className="card-title">Sign in to create a Pact</h2>
            <p className="helper">Pacts are shared with your partner, so we need to know who you are.</p>
            <Link className="button button-primary" href="/login?next=/pacts/new">Sign in</Link>
          </div>
        )}

        {load.status === 'ready' && !sent && (
          <PactForm
            key={formKey}
            api={api}
            context={load.context}
            today={today}
            onDirtyChange={handleDirtyChange}
            onSent={handleSent}
          />
        )}

        {sent && <SentConfirmation sent={sent} onStartOver={startOver} forceDemo={searchParams.get('demo') === '1'} />}
      </main>

      <BottomNav active="new-pact" onNavigate={(href, event) => requestLeave(href, event)} />

      <ConfirmDialog
        open={pendingLeave !== null}
        title="Discard this Pact?"
        body="You've started filling this in. If you leave now, your answers won't be saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onCancel={() => setPendingLeave(null)}
        onConfirm={() => {
          const target = pendingLeave;
          setPendingLeave(null);
          setDirty(false);
          leave(target);
        }}
      />
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="visually-hidden">Loading your Pact settings…</p>
      {[132, 210, 180, 150].map((height, i) => (
        <div key={i} className="card skeleton" style={{ height }} aria-hidden="true">
          <span className="skeleton-line" style={{ width: '45%' }} />
          <span className="skeleton-line" style={{ width: '90%', height: 40 }} />
          <span className="skeleton-line" style={{ width: '70%' }} />
        </div>
      ))}
    </div>
  );
}

function SentConfirmation({ sent, onStartOver, forceDemo }) {
  const first = sent.partnerName?.split(' ')[0];
  let title;
  let body;
  if (sent.partnerMode === 'current') {
    title = `Sent to ${first}`;
    body = `${first} gets a request to accept "${sent.name}". The Pact starts once you both confirm. We'll let you know on Home when ${first} answers.`;
  } else if (sent.partnerMode === 'match') {
    title = 'Looking for your partner';
    body = `We're matching "${sent.name}" with someone who has the same goal type and overlapping study times. If nobody turns up in 48 hours, we'll suggest inviting a friend.`;
  } else {
    title = 'Invite ready';
    body = sent.inviteContact
      ? `We'll send ${sent.inviteContact} a link to join "${sent.name}". The Pact starts once you both confirm.`
      : `Share your invite link so your friend can join "${sent.name}". The Pact starts once you both confirm.`;
  }

  return (
    <div className="card state-card state-success" role="status">
      <CheckCircleIcon size={36} />
      <h2 className="card-title">{title}</h2>
      <p className="helper">{body}</p>
      <Link className="button button-primary button-block" href="/">Go to Home</Link>
      {sent.partnerMode === 'current' && (
        <Link className="button button-outline button-block" href={forceDemo ? '/chat?demo=1' : '/chat'}>Message {first}</Link>
      )}
      <button type="button" className="button button-quiet" onClick={onStartOver}>Create another Pact</button>
    </div>
  );
}
