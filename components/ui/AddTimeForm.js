'use client';

// "+ Add time" form from the Figma annotations: pick day(s), a start and an
// end time, then Add or Cancel. Profile can reuse it for preferred times.

import { useState } from 'react';
import { DAYS, validateSlot } from '@/lib/pact/times';

export default function AddTimeForm({ onAdd, onCancel, idPrefix = 'add-time' }) {
  const [days, setDays] = useState([]);
  const [start, setStart] = useState('18:00');
  const [end, setEnd] = useState('20:00');
  const [error, setError] = useState(null);

  function toggleDay(value) {
    setDays((current) => (current.includes(value) ? current.filter((d) => d !== value) : [...current, value]));
    setError(null);
  }

  function handleAdd() {
    const slot = { days, start, end };
    const message = validateSlot(slot);
    if (message) {
      setError(message);
      return;
    }
    onAdd(slot);
  }

  const errorId = `${idPrefix}-error`;
  return (
    <div className="inline-form" role="group" aria-label="Add a study time">
      <fieldset className="field">
        <legend className="field-label">Day(s)</legend>
        <div className="day-picker">
          {DAYS.map((day) => (
            <button
              key={day.value}
              type="button"
              className={`day${days.includes(day.value) ? ' is-selected' : ''}`}
              aria-pressed={days.includes(day.value)}
              aria-label={day.long}
              onClick={() => toggleDay(day.value)}
            >
              {day.short.slice(0, 2)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="time-row">
        <label className="field">
          <span className="field-label">Start</span>
          <input type="time" className="input" value={start} onChange={(e) => { setStart(e.target.value); setError(null); }} />
        </label>
        <label className="field">
          <span className="field-label">End</span>
          <input type="time" className="input" value={end} onChange={(e) => { setEnd(e.target.value); setError(null); }} />
        </label>
      </div>
      {error && <p id={errorId} className="field-error" role="alert">{error}</p>}
      <div className="inline-actions">
        <button type="button" className="button button-small button-primary" onClick={handleAdd}>Add</button>
        <button type="button" className="button button-small button-quiet" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
