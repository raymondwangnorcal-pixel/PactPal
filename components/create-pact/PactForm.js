'use client';

// The editable form. Owns the form state, validation and the send request,
// and reports "has unsaved changes" up so the screen can ask before leaving.

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { withTimeout } from '@/lib/api';
import { createInitialState, isDirty, pactReducer, toPayload, validatePact } from '@/lib/pact/form';
import Toast from '@/components/ui/Toast';
import { AlertIcon } from '@/components/ui/icons';
import {
  CheckinSection,
  GoalSection,
  MilestonesSection,
  PartnerSection,
  ScheduleSection,
  TimelineSection,
  fieldId,
} from './sections';

const SEND_TIMEOUT_MS = 15000;

function sendLabel(state, context) {
  if (state.partnerMode === 'current') return `Send Pact to ${context.currentPartner.displayName.split(' ')[0]}`;
  if (state.partnerMode === 'match') return 'Find my partner';
  return 'Create invite';
}

function sendNote(state, context) {
  if (state.partnerMode === 'current') {
    const first = context.currentPartner.displayName.split(' ')[0];
    return `${first} gets a request to accept. The Pact starts once you both confirm.`;
  }
  // Wording from the Figma STATE note on "Confirmation Note".
  if (state.partnerMode === 'match') return 'We’ll match you within 48 hours.';
  return 'Your friend joins once they accept the invite.';
}

export default function PactForm({ api, context, today, onDirtyChange, onSent }) {
  const [state, dispatch] = useReducer(pactReducer, null, () => createInitialState(context, today));
  const initialRef = useRef(state);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [send, setSend] = useState({ status: 'idle', message: null }); // idle | sending | failed
  const [toast, setToast] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const bannerRef = useRef(null);
  const sendingRef = useRef(false);

  // Errors appear after the first Send attempt, then update live as fields are fixed.
  const errors = submitAttempted ? validatePact(state, context, today) : {};
  const errorCount = Object.keys(errors).length;
  const sending = send.status === 'sending';

  useEffect(() => {
    onDirtyChange(isDirty(state, initialRef.current));
  }, [state, onDirtyChange]);

  useEffect(() => {
    if (send.status === 'failed') bannerRef.current?.focus();
  }, [send]);

  const dismissToast = useCallback(() => setToast(null), []);

  function removeMilestone(milestone) {
    const index = state.milestones.findIndex((m) => m.id === milestone.id);
    dispatch({ type: 'removeMilestone', id: milestone.id });
    setToast({
      message: 'Milestone removed.',
      actionLabel: 'Undo',
      onAction: () => dispatch({ type: 'restoreMilestone', milestone, index }),
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (sendingRef.current) return; // ignore double taps
    setSubmitAttempted(true);

    const found = validatePact(state, context, today);
    const keys = Object.keys(found);
    if (keys.length > 0) {
      setAnnouncement(keys.length === 1 ? '1 thing needs fixing before you send.' : `${keys.length} things need fixing before you send.`);
      const first = document.getElementById(fieldId(keys[0]));
      first?.focus();
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }

    sendingRef.current = true;
    setSend({ status: 'sending', message: null });
    setAnnouncement('Sending your Pact…');
    try {
      const result = await withTimeout(
        api.createPact(toPayload(state, context)),
        SEND_TIMEOUT_MS,
        "Couldn't send. It's taking too long. Check your connection and try again.",
      );
      setAnnouncement('');
      onSent({
        ...result,
        name: state.name.trim(),
        partnerMode: state.partnerMode,
        partnerName: context.currentPartner?.displayName ?? null,
        inviteContact: state.inviteContact.trim(),
        inviteToken: state.inviteToken,
      });
    } catch (error) {
      setSend({ status: 'failed', message: error.userMessage ?? "Couldn't send. Try again." });
      setAnnouncement('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      sendingRef.current = false;
    }
  }

  return (
    <form className="pact-form" onSubmit={handleSubmit} noValidate aria-busy={sending}>
      {send.status === 'failed' && (
        <div className="banner banner-error" role="alert" tabIndex={-1} ref={bannerRef}>
          <AlertIcon />
          <span>{send.message} Your answers are still here.</span>
        </div>
      )}
      {submitAttempted && errorCount > 0 && (
        <div className="banner banner-error" aria-hidden="true">
          <AlertIcon />
          <span>{errorCount === 1 ? '1 thing needs fixing before you send.' : `${errorCount} things need fixing before you send.`}</span>
        </div>
      )}

      {/* A disabled fieldset locks every control while the request is in flight. */}
      <fieldset className="form-body" disabled={sending}>
        <GoalSection state={state} dispatch={dispatch} errors={errors} />
        <PartnerSection state={state} dispatch={dispatch} errors={errors} currentPartner={context.currentPartner} />
        <TimelineSection state={state} dispatch={dispatch} errors={errors} today={today} />
        <MilestonesSection state={state} dispatch={dispatch} errors={errors} onRemove={removeMilestone} />
        <ScheduleSection state={state} dispatch={dispatch} errors={errors} />
        <CheckinSection state={state} dispatch={dispatch} />
      </fieldset>

      <div className="send-area">
        <button type="submit" className="button button-primary button-block" disabled={sending} aria-describedby="send-note">
          {sending ? (
            <>
              <span className="spinner" aria-hidden="true" /> Sending…
            </>
          ) : (
            sendLabel(state, context)
          )}
        </button>
        <p id="send-note" className="send-note">{sendNote(state, context)}</p>
      </div>

      <p className="visually-hidden" role="status" aria-live="polite">{announcement}</p>
      <Toast toast={toast} onDismiss={dismissToast} />
    </form>
  );
}
