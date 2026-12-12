'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { AlertIcon } from '@/components/ui/icons';

function safeNext(value) {
  // Only follow links inside this app.
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/pacts/new';
}

function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState({ state: 'idle', message: null });

  if (!isSupabaseConfigured()) {
    return (
      <div className="card state-card">
        <h2 className="card-title">No sign-in needed</h2>
        <p className="helper">The app is running in demo mode with sample data, so you&apos;re already Jamie Lee.</p>
        <Link className="button button-primary" href={next}>Continue</Link>
      </div>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setStatus({ state: 'failed', message: 'Enter your email and password.' });
      return;
    }
    setStatus({ state: 'signing-in', message: null });
    const { error } = await getSupabaseBrowserClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      const message = error.message?.toLowerCase().includes('invalid')
        ? "That email and password don't match. Try again."
        : "Couldn't sign in. Check your connection and try again.";
      setStatus({ state: 'failed', message });
      return;
    }
    router.replace(next);
  }

  const busy = status.state === 'signing-in';
  return (
    <form className="card" onSubmit={handleSubmit} noValidate aria-busy={busy}>
      {status.state === 'failed' && (
        <div className="banner banner-error" role="alert"><AlertIcon /><span>{status.message}</span></div>
      )}
      <fieldset className="form-body" disabled={busy}>
        <label className="field">
          <span className="field-label">Email</span>
          <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
      </fieldset>
      <button type="submit" className="button button-primary button-block" disabled={busy}>
        {busy ? (<><span className="spinner" aria-hidden="true" /> Signing in…</>) : 'Sign in'}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="screen screen-no-nav">
      <header className="screen-header">
        <div>
          <h1 className="screen-title">Sign in</h1>
          <p className="screen-subtitle">Welcome back to PactPal.</p>
        </div>
      </header>
      <main>
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </main>
    </div>
  );
}
