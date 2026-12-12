'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import BottomNav from '@/components/ui/BottomNav';
import { getApi, withTimeout } from '@/lib/api';

const loadError = "Couldn't load your dashboard. Try again.";
const dateLabel = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const firstName = (name) => name?.trim().split(/\s+/)[0];
const initials = (name) => Array.from(name?.trim() ?? '')[0]?.toUpperCase() || 'P';

export function HomeShell({ data = null, loading = false, forceDemo = false, demo = false, children = null }) {
  const suffix = forceDemo ? '?demo=1' : '';
  const first = firstName(data?.displayName);
  return (
    <div className="screen dashboard-screen home-screen">
      <header className="dashboard-header home-header">
        <Link className="avatar home-avatar" href={`/profile${suffix}`} aria-label="Open Profile">
          <span aria-hidden="true">{initials(first)}</span>
        </Link>
        <div className="dashboard-heading">
          <h1>{first ? `Hi, ${first}` : 'Home'}</h1>
          {data && <p>{dateLabel.format(data.now)}{demo && <span className="dashboard-mode"> • Demo</span>}</p>}
        </div>
        {data && <Notifications data={data} suffix={suffix} />}
      </header>
      <main className="home-content">
        {loading && <p className="card state-card dashboard-feedback" role="status">Loading dashboard…</p>}
        {children}
      </main>
      <BottomNav active="home" iconFolder="/home" demo={forceDemo} />
    </div>
  );
}

export default function HomeScreen() {
  const params = useSearchParams();
  const api = useMemo(() => getApi(params), [params]);
  /** @type {{ status: 'loading' | 'ready' | 'error' | 'auth', data?: Awaited<ReturnType<ReturnType<typeof getApi>['loadHome']>>, message?: string }} */
  const initialView = { status: 'loading' };
  const [view, setView] = useState(initialView);
  const [attempt, setAttempt] = useState(0);
  const forceDemo = params.get('demo') === '1';
  const suffix = forceDemo ? '?demo=1' : '';

  useEffect(() => {
    let current = true;
    withTimeout(api.loadHome(), 15_000, loadError).then(
      (data) => { if (current) setView({ status: 'ready', data }); },
      (error) => {
        if (current) setView({ status: error.kind === 'auth' ? 'auth' : 'error', message: error.userMessage ?? loadError });
      },
    );
    return () => { current = false; };
  }, [api, attempt]);

  // Derive the current badge again as a live session starts or ends.
  useEffect(() => {
    if (api.mode === 'demo' || view.status !== 'ready') return;
    let active = true;
    let refreshing = false;
    function refresh() {
      if (refreshing || document.visibilityState !== 'visible') return;
      refreshing = true;
      withTimeout(api.loadHome(), 15_000, loadError).then((data) => {
        if (active) setView({ status: 'ready', data });
      }).catch((error) => {
        if (active && error.kind === 'auth') setView({ status: 'auth' });
      }).finally(() => { refreshing = false; });
    }
    const timer = setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [api, view.status]);

  return (
    <HomeShell data={view.data} loading={view.status === 'loading'} forceDemo={forceDemo} demo={api.mode === 'demo'}>
      {view.status === 'auth' && (
        <div className="card state-card">
          <h2 className="card-title">Sign in to see your dashboard</h2>
          <Link className="button button-primary" href="/login?next=/">Sign in</Link>
        </div>
      )}
      {view.status === 'error' && (
        <div className="card state-card">
          <p role="alert">{view.message}</p>
          <button className="button button-primary" type="button" onClick={() => {
            setView({ status: 'loading' });
            setAttempt((count) => count + 1);
          }}>Try again</button>
        </div>
      )}
      {view.data && <Dashboard data={view.data} suffix={suffix} />}
    </HomeShell>
  );
}

function Dashboard({ data, suffix }) {
  return (
    <>
      <SessionCard data={data} suffix={suffix} />
      <div className="home-shortcuts">
        <Shortcut href={`/pacts/new${suffix}`} icon="new-pact" label="New Pact" detail="Start a new commitment" />
        <Shortcut href={`/check-in${suffix}`} icon="check-in" label="Check in" detail="Log your latest session" />
      </div>
      {data.session?.today && <Tasks session={data.session} suffix={suffix} />}
    </>
  );
}

function Shortcut({ href, icon, label, detail }) {
  return (
    <Link className="card home-shortcut" href={href}>
      <Image src={`/home/shortcut-${icon}.svg`} width={22} height={22} alt="" unoptimized />
      <span>{label}</span>
      <span className="helper">{detail}</span>
    </Link>
  );
}

function SessionCard({ data, suffix }) {
  const [demoNotice, setDemoNotice] = useState(false);
  if (!data.hasPact) {
    return (
      <section className="card home-empty">
        <h2>No Pacts yet</h2>
        <p className="helper">Start a study commitment to stay accountable</p>
        <Link className="button button-primary button-block" href={`/pacts/new${suffix}`}>Create a Pact</Link>
      </section>
    );
  }

  const { session, planned, partner, canChat, link } = data;
  if (!session) {
    return (
      <section className="card home-session">
        <h2>{planned ? 'Next planned session' : 'No scheduled sessions'}</h2>
        <p>{planned?.details}</p>
        <p className="helper">{planned?.time ?? 'Your Pact is active. Session dates will appear here once scheduled.'}</p>
      </section>
    );
  }

  const chatHref = `/chat${suffix}`;
  const checkInHref = `/check-in${suffix}`;
  const statusLabel = {
    upcoming: 'Upcoming', soon: `Starts in ${session.startsIn} min`, live: 'Live now',
    due: 'Check in', complete: 'Checked in',
  }[session.status];
  const canJoin = ['soon', 'live'].includes(session.status);
  const partnerText = partner && <><span className="avatar" aria-hidden="true">{initials(partner)}</span>With {partner}, your study partner</>;
  return (
    <section className="card home-session" aria-label={session.title}>
      <div className="home-card-heading">
        <h2>{session.title}</h2>
        <span className="home-badge">{statusLabel}</span>
      </div>
      <p>{session.pact}</p>
      <p className="helper">{session.details}</p>
      {partner && (canChat
        ? <Link className="home-partner" href={chatHref}>{partnerText}</Link>
        : <p className="home-partner">{partnerText}</p>)}
      {session.status === 'due' ? (
        <Link className="button button-primary button-block" href={checkInHref}>Check in now</Link>
      ) : session.today && session.status !== 'complete' && (
        session.virtual ? (
          link ? (
            canJoin && link !== 'demo'
              ? <a className="button button-primary button-block" href={link} target="_blank" rel="noopener noreferrer">Join virtual room</a>
              : <button type="button" className="button button-primary button-block" disabled={!canJoin} onClick={() => setDemoNotice(true)}>Join virtual room</button>
          ) : <div className="home-missing-link">
            <p className="helper">{canChat ? `No link yet. Ask ${firstName(partner) ?? 'your partner'} in Chat.` : 'No meeting link yet.'}</p>
            {canChat && <Link className="button button-outline" href={chatHref}>Go to Chat</Link>}
          </div>
        ) : session.location && <p className="helper">{session.location}</p>
      )}
      {demoNotice && <p className="helper" role="status">This demo uses a sample session. A real meeting link opens here.</p>}
    </section>
  );
}

function Tasks({ session, suffix }) {
  const completed = session.tasks.filter(({ done }) => done).length;
  return (
    <section className="card home-tasks">
      <div className="home-card-heading">
        <h2>Tasks for today&apos;s session</h2>
        <span className="helper">{completed} of {session.tasks.length} done</span>
      </div>
      {session.milestone && <p className="home-milestone">This week&apos;s milestone: {session.milestone}</p>}
      {session.tasks.length > 0 ? (
        <ul className="home-task-list">
          {session.tasks.map(({ done, title }, index) => (
            <li key={`${title}-${index}`} className={done ? 'home-task done' : 'home-task'}>
              <span className="home-task-check" aria-hidden="true">{done && '✓'}</span>
              <span className="visually-hidden">{done ? 'Done: ' : 'To do: '}</span>
              <span>{title}</span>
            </li>
          ))}
        </ul>
      ) : <p className="helper">No tasks yet</p>}
      <Link className="add-button" href={`/check-in${suffix}`} aria-label="Add task in Check-in">+ Add task</Link>
    </section>
  );
}

function Notifications({ data, suffix }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const ref = useRef(null);
  const button = useRef(null);
  const events = [];
  if (data.session?.partnerCheckedIn) events.push({ label: `${data.partner ?? 'Your partner'} checked in.`, path: '/check-in' });
  if (data.session?.status === 'due') events.push({ label: 'Your check-in is due.', path: '/check-in' });
  if (data.session?.status === 'soon') events.push({ label: `Your session starts in ${data.session.startsIn} min.`, path: '/' });

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!ref.current?.contains(event.target)) setOpen(false);
    }
    function escape(event) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className="home-notifications" ref={ref}>
      <button className="icon-button home-bell" type="button" ref={button} aria-expanded={open} aria-controls={open ? 'home-updates' : undefined}
        aria-label={events.length && !seen ? 'Notifications, unread updates' : 'Notifications'}
        onClick={() => { setOpen(!open); setSeen(true); }}>
        <Image src={events.length && !seen ? '/home/bell.svg' : '/home/bell-read.svg'} alt="" width={44} height={44} unoptimized />
      </button>
      {open && (
        <section id="home-updates" className="card home-updates" aria-label="Notifications">
          <h2>Notifications</h2>
          {events.length ? events.map(({ label, path }) => (
            <Link key={label} href={`${path}${suffix}`} onClick={() => setOpen(false)}>{label}</Link>
          )) : <p className="helper">No new updates.</p>}
          {events.length > 0 && <button className="button button-quiet" type="button" onClick={() => { setSeen(true); setOpen(false); button.current?.focus(); }}>Mark all as read</button>}
        </section>
      )}
    </div>
  );
}
