import { useId, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '../ui';

export function TagInput({
  label,
  hint,
  error,
  value = [],
  onChange,
  placeholder = 'Type and press Enter',
  maxItems = 15,
  maxLength = 40,
  disabled = false,
}) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState('');

  const displayError = error || localError;
  const atLimit = value.length >= maxItems;

  const commitItem = (rawValue) => {
    const cleaned = rawValue.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;

    if (atLimit) {
      setLocalError(`You can add up to ${maxItems} items.`);
      return;
    }

    if (cleaned.length > maxLength) {
      setLocalError(`Each item must be ${maxLength} characters or fewer.`);
      return;
    }

    const exists = value.some(
      (item) => item.toLowerCase() === cleaned.toLowerCase(),
    );
    if (exists) {
      setLocalError(`"${cleaned}" is already added.`);
      setDraft('');
      return;
    }

    setLocalError('');
    setDraft('');
    onChange?.([...value, cleaned]);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitItem(draft);
    } else if (
      event.key === 'Backspace' &&
      draft === '' &&
      value.length > 0 &&
      !disabled
    ) {
      event.preventDefault();
      onChange?.(value.slice(0, -1));
      setLocalError('');
    }
  };

  const handleRemove = (index) => {
    if (disabled) return;
    setLocalError('');
    onChange?.(value.filter((_, idx) => idx !== index));
  };

  return (
    <div className="flex flex-col gap-2 w-full">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={id} className="text-sm font-medium text-foreground">
            {label}
          </label>
          <span className="text-xs font-mono tabular-nums text-muted">
            {value.length}/{maxItems}
          </span>
        </div>
      )}

      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          value={draft}
          disabled={disabled || atLimit}
          placeholder={atLimit ? `Limit of ${maxItems} reached` : placeholder}
          onChange={(e) => {
            setDraft(e.target.value);
            if (localError) setLocalError('');
          }}
          onKeyDown={handleKeyDown}
          className={`flex-1 min-h-[42px] rounded-md bg-surface-raised border text-sm text-foreground placeholder:text-muted px-3.5 py-2 transition-colors duration-150 focus:outline-none focus:border-accent disabled:opacity-50 disabled:cursor-not-allowed ${
            displayError ? 'border-danger' : 'border-border'
          }`}
        />
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || atLimit || !draft.trim()}
          onClick={() => commitItem(draft)}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add</span>
        </Button>
      </div>

      {value.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {value.map((item, idx) => (
            <button
              key={item}
              type="button"
              disabled={disabled}
              onClick={() => handleRemove(idx)}
              aria-label={`Remove ${item}`}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-md bg-surface-raised border border-border text-sm text-foreground hover:border-danger/60 hover:bg-danger-subtle hover:text-danger-text transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{item}</span>
              <X className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {displayError ? (
        <p className="text-xs text-danger-text" role="alert">
          {displayError}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
