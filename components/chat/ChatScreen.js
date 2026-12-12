'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import BottomNav, { TABS } from '@/components/ui/BottomNav';
import { AlertIcon } from '@/components/ui/icons';
import { getApi, withTimeout } from '@/lib/api';
import { messageBody } from '@/lib/chat/model';
import ChatComposer from './ChatComposer';

const LOAD_ERROR = "Couldn't load the conversation.";
const SEND_ERROR = "Couldn't send the message.";
const TIMEOUT = 15_000;
const NAV_ICONS = Object.fromEntries(TABS.map(({ key }) => [key, `/chat/${key}.svg`]));
const messageTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const messageDateTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

export function ChatShell({ demo, partner, loading, refresh, refreshing, children, composer }) {
  return (
    <div className="chat-screen screen">
      <header className="chat-header">
        {partner && <span className="avatar" aria-hidden="true">{Array.from(partner.displayName)[0]?.toUpperCase()}</span>}
        <div className="chat-heading">
          <h1>{partner?.displayName ?? 'Chat'}</h1>
          {partner && <p>Study partner{demo && ' • Online (demo)'}</p>}
        </div>
        {demo && <span className="chat-demo" title="Sample data. Messages are saved in this browser.">Demo mode</span>}
        {refresh && (
          <button className="button button-outline chat-refresh" type="button" onClick={refresh} aria-disabled={refreshing}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        )}
      </header>
      <main className="chat-main">
        {loading && (
          <div className="card chat-loading" role="status">
            <span className="skeleton-line" aria-hidden="true" />
            Loading conversation…
          </div>
        )}
        {children}
      </main>
      {composer}
      <div className="chat-nav"><BottomNav active="chat" iconSources={NAV_ICONS} /></div>
    </div>
  );
}

export default function ChatScreen() {
  const params = useSearchParams();
  const api = useMemo(() => getApi(params), [params]);
  return <ChatView key={params.toString()} api={api} />;
}

function ChatView({ api }) {
  const demo = api.mode === 'demo';
  const [view, setView] = useState({ status: 'loading' });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState(null);
  const [draft, setDraft] = useState('');
  const [submission, setSubmission] = useState({ status: 'idle' });
  const action = useRef(null);
  const history = useRef(null);
  const scrollToLatest = useRef(true);
  const input = useRef(null);

  useEffect(() => {
    let active = true;
    withTimeout(api.loadChat(), TIMEOUT, LOAD_ERROR)
      .then((data) => { if (active) setView({ status: 'ready', data }); })
      .catch((error) => {
        if (active) setView({ status: error.kind === 'auth' ? 'auth' : 'error', message: error.userMessage ?? LOAD_ERROR });
      });
    return () => { active = false; };
  }, [api, loadAttempt]);

  const { partner, userId, messages, pact, pactUnavailable } = view.data ?? {};

  useLayoutEffect(() => {
    if (scrollToLatest.current && history.current) {
      history.current.scrollTop = history.current.scrollHeight;
      scrollToLatest.current = false;
    }
  }, [messages, submission.status]);

  function editDraft(value) {
    setDraft(value);
    setSubmission({ status: 'idle' });
  }

  async function refresh() {
    if (action.current) return;
    action.current = 'refresh';
    setRefreshing(true);
    setRefreshNotice(null);
    try {
      const data = await withTimeout(api.loadChat(), TIMEOUT, LOAD_ERROR);
      const changedPartner = data.userId !== userId || data.partner?.id !== partner.id;
      const list = history.current;
      scrollToLatest.current = changedPartner || !list || list.scrollHeight - list.scrollTop - list.clientHeight < 72;
      if (changedPartner) editDraft('');
      setView({ status: 'ready', data });
      setRefreshNotice({ text: 'Conversation refreshed.' });
    } catch (error) {
      if (error.kind === 'auth') {
        editDraft('');
        setView({ status: 'auth' });
      } else {
        setRefreshNotice({ error: true, text: error.userMessage ?? LOAD_ERROR });
      }
    } finally {
      action.current = null;
      setRefreshing(false);
    }
  }

  async function send(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = messageBody(draft);
    if (!body || action.current || !partner) return;

    const message = submission.message ?? {
      id: crypto.randomUUID(),
      sender_id: userId,
      recipient_id: partner.id,
      body,
    };
    action.current = 'send';
    setSubmission({ status: 'sending' });
    try {
      const saved = await withTimeout(api.sendMessage(message), TIMEOUT, SEND_ERROR);
      scrollToLatest.current = true;
      setView((current) => {
        if (current.data.messages.some(({ id }) => id === saved.id)) return current;
        return { ...current, data: { ...current.data, messages: [...current.data.messages, saved] } };
      });
      setDraft('');
      setSubmission({ status: 'sent' });
      if (document.activeElement === document.body || form.contains(document.activeElement)) {
        input.current?.focus({ preventScroll: true });
      }
    } catch (error) {
      setSubmission({ status: 'error', message, text: error.userMessage ?? SEND_ERROR });
    } finally {
      action.current = null;
    }
  }

  function retryLoad() {
    setView({ status: 'loading' });
    setLoadAttempt((attempt) => attempt + 1);
  }

  return (
    <ChatShell
      partner={partner}
      demo={demo}
      loading={view.status === 'loading'}
      refresh={!demo && partner ? refresh : null}
      refreshing={refreshing}
      composer={partner && (
        <ChatComposer
          draft={draft}
          onChange={editDraft}
          onSend={send}
          submission={submission}
          refreshing={refreshing}
          inputRef={input}
        />
      )}
    >
      {view.status === 'auth' && (
        <div className="card state-card">
          <h2 className="card-title">Sign in to open Chat</h2>
          <Link className="button button-primary" href="/login?next=/chat">Sign in</Link>
        </div>
      )}
      {view.status === 'error' && (
        <div className="card state-card">
          <AlertIcon size={28} />
          <p className="card-title" role="alert">{view.message}</p>
          <button className="button button-primary" type="button" onClick={retryLoad}>Try again</button>
        </div>
      )}
      {view.status === 'ready' && !partner && (
        <div className="card state-card">
          <h2 className="card-title">No study partner yet</h2>
          <p className="helper">Chat is available once you have a study partner.</p>
          <Link className="button button-outline" href={demo ? '/pacts/new?demo=1' : '/pacts/new'}>New Pact</Link>
        </div>
      )}
      {partner && (
        <>
          <PactCard pact={pact} unavailable={pactUnavailable} />
          {refreshNotice && <p className={refreshNotice.error ? 'field-error' : 'visually-hidden'} role={refreshNotice.error ? 'alert' : 'status'}>{refreshNotice.text}</p>}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users must be able to scroll the history. */}
          <div className="chat-history" ref={history} role="region" aria-label="Conversation history" tabIndex={0}>
            {!messages.length ? (
              <div className="card state-card">
                <h2 className="card-title">No messages yet</h2>
                <p className="helper">Say hello to start the conversation.</p>
              </div>
            ) : (
              // eslint-disable-next-line jsx-a11y/no-redundant-roles -- Safari needs the role when list markers are removed.
              <ol className="chat-messages" role="list">
                {messages.map((message) => <Message key={message.id} message={message} outgoing={message.sender_id === userId} partner={partner} />)}
              </ol>
            )}
          </div>
        </>
      )}
    </ChatShell>
  );
}

function PactCard({ pact, unavailable }) {
  if (!pact) {
    return (
      <section className="card chat-pact">
        <h2>Upcoming pact</h2>
        <p>{unavailable ? 'Pact details are unavailable. Refresh to try again.' : 'No upcoming pact with your study partner.'}</p>
      </section>
    );
  }

  return (
    <section className="card chat-pact">
      <div className="chat-pact-title">
        <h2>{pact.title}</h2>
        <span className="chat-pact-status">{pact.status}</span>
      </div>
      <p>{pact.time}</p>
      <p>{pact.details}</p>
    </section>
  );
}

function Message({ message, outgoing, partner }) {
  const timestamp = new Date(message.created_at);
  return (
    <li className={outgoing ? 'chat-message outgoing' : 'chat-message'} data-sample={message.id.startsWith('demo-message-') ? message.id : undefined}>
      <div className="chat-message-meta">
        <span>{outgoing ? 'You' : partner.displayName}</span>
        <time dateTime={message.created_at} title={messageDateTime.format(timestamp)}>
          <span className="visually-hidden">{messageDateTime.format(timestamp)}</span>
          <span aria-hidden="true">{messageTime.format(timestamp)}</span>
        </time>
      </div>
      <p className="chat-bubble">{message.body}</p>
    </li>
  );
}
