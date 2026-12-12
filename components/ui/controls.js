'use client';

// Form controls styled like the Figma file. Pick-one controls are real radio
// buttons and pick-many controls are real checkboxes (visually hidden), so
// keyboards and screen readers get native behavior for free.

import { MinusIcon, PlusIcon } from './icons';

export function Card({ title, aside = null, children, className = '', titleId }) {
  return (
    <section className={`card ${className}`} aria-labelledby={titleId}>
      {(title || aside) && (
        <div className="card-header">
          {title && <h2 id={titleId} className="card-title">{title}</h2>}
          {aside && <span className="card-aside">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

export function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} className="field-error">
      {message}
    </p>
  );
}

/**
 * A labelled group of pick-one options.
 * variant: 'chips' (wrapping pills) or 'segmented' (equal-width buttons).
 */
export function RadioGroup({
  legend, name, options, value, onChange, variant = 'segmented',
  error = null, errorId = undefined, groupId = undefined, columns = undefined,
}) {
  return (
    <fieldset
      className="field"
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className="field-label">{legend}</legend>
      <div
        id={groupId}
        tabIndex={-1}
        className={variant === 'chips' ? 'chip-row' : 'segmented'}
        style={columns ? { gridTemplateColumns: columns } : undefined}
      >
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label key={option.value} className={`${variant === 'chips' ? 'chip' : 'segment'}${checked ? ' is-selected' : ''}`}>
              <input
                type="radio"
                className="visually-hidden"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
              />
              {option.label}
            </label>
          );
        })}
      </div>
      <FieldError id={errorId} message={error} />
    </fieldset>
  );
}

export function CheckChip({ label, checked, onChange }) {
  return (
    <label className={`chip${checked ? ' is-selected' : ''}`}>
      <input type="checkbox" className="visually-hidden" checked={checked} onChange={onChange} />
      {label}
    </label>
  );
}

export function AddButton({ children, ...props }) {
  return (
    <button type="button" className="add-button" {...props}>
      + {children}
    </button>
  );
}

export function Stepper({ label, labelId, value, min, max, onChange, format }) {
  return (
    <div className="field">
      <span className="field-label" id={labelId}>{label}</span>
      <div className="stepper" role="group" aria-labelledby={labelId}>
        <button
          type="button"
          className="stepper-button"
          onClick={() => onChange(value - 1)}
          disabled={value <= min}
          aria-label="One fewer session per week"
        >
          <MinusIcon />
        </button>
        <output className="stepper-value" aria-live="polite">{format(value)}</output>
        <button
          type="button"
          className="stepper-button"
          onClick={() => onChange(value + 1)}
          disabled={value >= max}
          aria-label="One more session per week"
        >
          <PlusIcon />
        </button>
      </div>
    </div>
  );
}

/** Three-stop slider: Gentle, Supportive, Firm. */
export function PressureSlider({ options, value, onChange, labelId }) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const current = options[index];
  const percent = (index / (options.length - 1)) * 100;
  return (
    <div className="field">
      <span className="field-label" id={labelId}>Accountability pressure</span>
      <div className="pressure-labels" aria-hidden="true">
        {options.map((o, i) => (
          <button
            type="button"
            tabIndex={-1}
            key={o.value}
            className={i === index ? 'is-current' : ''}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      <input
        type="range"
        className="pressure-slider"
        min={0}
        max={options.length - 1}
        step={1}
        value={index}
        aria-labelledby={labelId}
        aria-valuetext={`${current.label}: ${current.detail}`}
        style={/** @type {import('react').CSSProperties & {'--fill': string}} */ ({ '--fill': `${percent}%` })}
        onChange={(event) => onChange(options[Number(event.target.value)].value)}
      />
      <p className="helper">{current.detail}</p>
    </div>
  );
}
