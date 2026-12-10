'use client';

import { useEffect, useRef } from 'react';

/**
 * Modal built on the native <dialog>, which traps focus and closes on Escape.
 * Styled like the Profile "Unsaved changes" frame in Figma.
 */
export default function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, onConfirm, onCancel }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      aria-describedby="dialog-body"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        // The backdrop belongs to the <dialog>, so check the click is outside its box.
        if (event.target !== ref.current) return;
        const box = ref.current.getBoundingClientRect();
        const inside = event.clientX >= box.left && event.clientX <= box.right
          && event.clientY >= box.top && event.clientY <= box.bottom;
        if (!inside) onCancel();
      }}
    >
      <h2 id="dialog-title" className="dialog-title">{title}</h2>
      <p id="dialog-body" className="dialog-body">{body}</p>
      <div className="dialog-actions">
        {/* The safe choice is the highlighted default; leaving is the outlined one. */}
        <button type="button" className="button button-primary" onClick={onCancel} autoFocus>
          {cancelLabel}
        </button>
        <button type="button" className="button button-outline" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
