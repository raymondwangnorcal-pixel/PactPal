'use client';

import { useEffect, useId, useRef } from 'react';

/**
 * Modal built on the native <dialog>, which traps focus and closes on Escape.
 * Styled like the Profile "Unsaved changes" frame in Figma.
 */
export default function ConfirmDialog({
  open, title, body, confirmLabel, cancelLabel, onConfirm, onCancel,
  saveLabel = null, onSave = undefined, busy = false, className = '',
}) {
  const ref = useRef(null);
  const cancelRef = useRef(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!open || busy || !dialog || Reflect.has(dialog, 'closedBy')) return;
    function dismissOnBackdrop(event) {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) onCancel();
    }
    dialog.addEventListener('click', dismissOnBackdrop);
    return () => dialog.removeEventListener('click', dismissOnBackdrop);
  }, [open, busy, onCancel]);

  const cancel = (
    <button ref={cancelRef} type="button" className={`button ${saveLabel ? 'button-quiet' : 'button-primary'}`} onClick={onCancel} disabled={busy}>
      {cancelLabel}
    </button>
  );

  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      closedby="any"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2 id={`${id}-title`} className="dialog-title">{title}</h2>
      <p id={`${id}-body`} className="dialog-body">{body}</p>
      <div className="dialog-actions">
        {saveLabel && (
          <button type="button" className="button button-primary" onClick={onSave} disabled={busy}>
            {busy ? 'Saving…' : saveLabel}
          </button>
        )}
        {!saveLabel && cancel}
        <button type="button" className="button button-outline" onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </button>
        {saveLabel && cancel}
      </div>
    </dialog>
  );
}
