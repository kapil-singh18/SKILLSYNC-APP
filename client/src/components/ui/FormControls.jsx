import { forwardRef, useId } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/**
 * Single-line text input with label, hint, and error state.
 */
export const Input = forwardRef(function Input(
  {
    label,
    hint,
    error,
    leftIcon = null,
    rightElement = null,
    id: providedId,
    className = '',
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span
            className="absolute left-3 text-muted pointer-events-none flex items-center"
            aria-hidden="true"
          >
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`w-full min-h-[42px] rounded-md bg-surface-raised border text-sm text-foreground placeholder:text-muted px-3.5 py-2 transition-colors duration-150 focus:outline-none focus:border-accent disabled:opacity-50 disabled:cursor-not-allowed ${leftIcon ? 'pl-10' : ''} ${rightElement ? 'pr-10' : ''} ${error ? 'border-danger' : 'border-border'} ${className}`}
          {...rest}
        />
        {rightElement && (
          <span className="absolute right-2.5 flex items-center">{rightElement}</span>
        )}
      </div>
      {error ? (
        <p id={errorId} className="text-xs text-danger-text" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

/**
 * Multi-line textarea control with label and validation error display.
 */
export const Textarea = forwardRef(function Textarea(
  {
    label,
    hint,
    error,
    rows = 4,
    id: providedId,
    className = '',
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={`w-full rounded-md bg-surface-raised border text-sm text-foreground placeholder:text-muted px-3.5 py-2.5 transition-colors duration-150 focus:outline-none focus:border-accent disabled:opacity-50 disabled:cursor-not-allowed ${error ? 'border-danger' : 'border-border'} ${className}`}
        {...rest}
      />
      {error ? (
        <p id={errorId} className="text-xs text-danger-text" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

/**
 * Styled native select input for high accessibility and mobile support.
 */
export const Select = forwardRef(function Select(
  {
    label,
    hint,
    error,
    options = [],
    placeholder,
    id: providedId,
    className = '',
    children,
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={id}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`w-full min-h-[42px] appearance-none rounded-md bg-surface-raised border text-sm text-foreground pl-3.5 pr-10 py-2 transition-colors duration-150 focus:outline-none focus:border-accent disabled:opacity-50 disabled:cursor-not-allowed ${error ? 'border-danger' : 'border-border'} ${className}`}
          {...rest}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
          {children}
        </select>
        <ChevronDown
          className="h-4 w-4 text-muted pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
      </div>
      {error ? (
        <p id={errorId} className="text-xs text-danger-text" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

/**
 * Accessible checkbox control with optional description.
 */
export const Checkbox = forwardRef(function Checkbox(
  {
    label,
    description,
    checked = false,
    onChange,
    disabled = false,
    id: providedId,
    className = '',
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId || generatedId;

  return (
    <label
      htmlFor={id}
      className={`inline-flex items-start gap-3 min-h-[40px] py-1.5 select-none ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
    >
      <span className="relative flex items-center justify-center mt-0.5 shrink-0">
        <input
          ref={ref}
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={onChange}
          className="peer sr-only"
          {...rest}
        />
        <span
          aria-hidden="true"
          className={`h-5 w-5 rounded-[6px] border flex items-center justify-center transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-accent ${
            checked
              ? 'bg-accent border-accent text-accent-foreground'
              : 'bg-surface-raised border-border'
          }`}
        >
          {checked && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
        </span>
      </span>
      {(label || description) && (
        <span className="flex flex-col">
          {label && <span className="text-sm font-medium text-foreground">{label}</span>}
          {description && <span className="text-xs text-muted">{description}</span>}
        </span>
      )}
    </label>
  );
});

/**
 * Accessible toggle switch control.
 */
export function Switch({
  checked = false,
  onCheckedChange,
  label,
  description,
  disabled = false,
  id: providedId,
  className = '',
}) {
  const generatedId = useId();
  const id = providedId || generatedId;

  return (
    <div className={`inline-flex items-center justify-between gap-3 min-h-[40px] ${className}`}>
      {(label || description) && (
        <label
          htmlFor={id}
          className={`flex flex-col ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
        >
          {label && <span className="text-sm font-medium text-foreground">{label}</span>}
          {description && <span className="text-xs text-muted">{description}</span>}
        </label>
      )}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange?.(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          checked
            ? 'bg-accent border-accent'
            : 'bg-surface border-border'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
            checked
              ? 'translate-x-6 bg-accent-foreground'
              : 'translate-x-1 bg-muted'
          }`}
        />
      </button>
    </div>
  );
}
