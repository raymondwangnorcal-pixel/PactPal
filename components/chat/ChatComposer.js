'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { MESSAGE_LIMIT, messageBody } from '@/lib/chat/model';

export default function ChatComposer({ draft, onChange, onSend, submission, refreshing, inputRef }) {
  const dialog = useRef(null);
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState('');
  const sending = submission.status === 'sending';
  const failed = submission.status === 'error';

  function addLink(event) {
    event.preventDefault();
    let url;
    try {
      url = new URL(link.trim());
    } catch {
      setLinkError('Enter an https:// or http:// link.');
      return;
    }
    if (!['https:', 'http:'].includes(url.protocol)) {
      setLinkError('Enter an https:// or http:// link.');
      return;
    }
    const value = [draft.trim(), url.href].filter(Boolean).join(' ');
    if (!messageBody(value)) {
      setLinkError('Shorten your draft before adding the link.');
      return;
    }
    onChange(value);
    dialog.current.close();
    inputRef.current?.focus();
  }

  return (
    <div className="chat-footer">
      <div className="chat-feedback">
        <span role="status">{sending ? 'Sending message…' : submission.status === 'sent' ? 'Message sent.' : ''}</span>
        {failed && <span role="alert">{submission.text}</span>}
      </div>
      <form className="chat-composer" onSubmit={onSend} aria-label="Send a message">
        <div className="chat-field">
          <button
            type="button"
            className="icon-button chat-add"
            aria-label="Add a meeting link"
            aria-haspopup="dialog"
            disabled={sending}
            onClick={() => {
              setLink('');
              setLinkError('');
              dialog.current.showModal();
            }}
          >
            <Image src="/chat/plus.svg" width={20} height={20} alt="" unoptimized />
          </button>
          <label className="visually-hidden" htmlFor="chat-message">Message</label>
          <input
            ref={inputRef}
            id="chat-message"
            name="message"
            value={draft}
            placeholder="Type a message..."
            autoComplete="off"
            maxLength={MESSAGE_LIMIT}
            readOnly={sending}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
        <button
          type="submit"
          className="button button-primary chat-send"
          disabled={!messageBody(draft) || refreshing || sending}
        >
          {failed ? 'Retry' : 'Send'}
        </button>
      </form>
      <dialog
        className="dialog chat-link-dialog"
        ref={dialog}
        aria-labelledby="chat-link-title"
        closedby="any"
      >
        <form onSubmit={addLink} noValidate>
          <h2 className="dialog-title" id="chat-link-title">Share a meeting link</h2>
          <label className="field">
            <span className="field-label">Meeting URL</span>
            <input
              className="input"
              type="url"
              placeholder="https://"
              value={link}
              aria-invalid={Boolean(linkError)}
              aria-describedby={linkError ? 'chat-link-error' : undefined}
              onChange={(event) => {
                setLink(event.target.value);
                setLinkError('');
              }}
            />
          </label>
          {linkError && <p className="field-error" id="chat-link-error" role="alert">{linkError}</p>}
          <div className="dialog-actions">
            <button className="button button-primary" type="submit">Add to message</button>
            <button className="button button-outline" type="button" onClick={() => dialog.current.close()}>Cancel</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
