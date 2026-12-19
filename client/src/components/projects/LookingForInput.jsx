import { useEffect, useId, useRef, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { suggestSkillsApi } from '../../api/profile';
import { Button } from '../ui';

export function LookingForInput({
  label = 'Skills needed',
  hint = 'Up to 8 skills to help matching peers and mentors discover your project.',
  error,
  value = [],
  onChange,
  maxItems = 8,
  maxLength = 40,
  disabled = false,
}) {
  const inputId = useId();
  const containerRef = useRef(null);

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [localError, setLocalError] = useState('');

  const atLimit = value.length >= maxItems;
  const displayError = error || localError;

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await suggestSkillsApi(trimmed);
        if (!cancelled) {
          const existing = new Set(value.map((v) => v.trim().toLowerCase()));
          const filtered = (res?.skills || []).filter(
            (item) => !existing.has(item.name.trim().toLowerCase()),
          );
          setSuggestions(filtered);
          setOpen(filtered.length > 0);
          setActiveIndex(-1);
        }
      } catch {
        if (!cancelled) {
          setSuggestions([]);
          setOpen(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, value]);

  useEffect(() => {
    const handlePointerDown = (e) => {
      if (!containerRef.current?.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const commitSkill = (rawName) => {
    const cleaned = rawName.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;

    if (atLimit) {
      setLocalError(`You can select up to ${maxItems} skills.`);
      return;
    }

    if (cleaned.length > maxLength) {
      setLocalError(`Skill names must be ${maxLength} characters or fewer.`);
      return;
    }

    if (!/[a-zA-Z0-9]/.test(cleaned)) {
      setLocalError('Skill name must include letters or numbers.');
      return;
    }

    const exists = value.some(
      (item) => item.trim().toLowerCase() === cleaned.toLowerCase(),
    );
    if (exists) {
      setLocalError(`"${cleaned}" is already added.`);
      setQuery('');
      setOpen(false);
      return;
    }

    setLocalError('');
    setQuery('');
    setSuggestions([]);
    setOpen(false);
    onChange?.([...value, cleaned]);
  };

  const handleKeyDown = (e) => {
    if (open && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          prev <= 0 ? suggestions.length - 1 : prev - 1,
        );
        return;
      }
      if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        commitSkill(suggestions[activeIndex].name);
        return;
      }
      if (e.key === 'Escape') {
        setOpen(false);
        return;
      }
    }

    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitSkill(query);
    } else if (
      e.key === 'Backspace' &&
      query === '' &&
      value.length > 0 &&
      !disabled
    ) {
      e.preventDefault();
      onChange?.(value.slice(0, -1));
      setLocalError('');
    }
  };

  return (
    <div ref={containerRef} className="flex flex-col gap-2 w-full">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-medium text-foreground">
          {label}
        </label>
        <span className="text-xs font-mono tabular-nums text-muted">
          {value.length}/{maxItems}
        </span>
      </div>

      <div className="relative flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id={inputId}
            type="text"
            value={query}
            disabled={disabled || atLimit}
            placeholder={
              atLimit
                ? `Limit of ${maxItems} skills reached`
                : 'Search skills catalog (e.g., React, Python)'
            }
            onChange={(e) => {
              const nextVal = e.target.value;
              setQuery(nextVal);
              if (nextVal.trim().length < 2) {
                setSuggestions([]);
                setOpen(false);
              }
              if (localError) setLocalError('');
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (suggestions.length > 0) setOpen(true);
            }}
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            className={`w-full min-h-[42px] rounded-md bg-surface-raised border text-sm text-foreground placeholder:text-muted pl-9 pr-3.5 py-2 transition-colors duration-150 focus:outline-none focus:border-accent disabled:opacity-50 disabled:cursor-not-allowed ${
              displayError ? 'border-danger' : 'border-border'
            }`}
          />

          {open && suggestions.length > 0 && (
            <ul
              role="listbox"
              className="absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto rounded-md bg-surface-raised border border-border shadow-md py-1"
            >
              {suggestions.map((item, idx) => (
                <li key={item.key || item.name} role="option" aria-selected={idx === activeIndex}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitSkill(item.name);
                    }}
                    className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      idx === activeIndex
                        ? 'bg-accent-subtle text-accent-text'
                        : 'text-foreground hover:bg-surface'
                    }`}
                  >
                    <span className="truncate">{item.name}</span>
                    {typeof item.usageCount === 'number' && (
                      <span className="text-xs font-mono tabular-nums text-muted">
                        {item.usageCount}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Button
          type="button"
          variant="secondary"
          disabled={disabled || atLimit || !query.trim()}
          onClick={() => commitSkill(query)}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add</span>
        </Button>
      </div>

      {loading && (
        <p className="text-xs text-muted">Searching skills catalog...</p>
      )}

      {value.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {value.map((item, idx) => (
            <button
              key={item}
              type="button"
              disabled={disabled}
              onClick={() => {
                setLocalError('');
                onChange?.(value.filter((_, i) => i !== idx));
              }}
              aria-label={`Remove ${item}`}
              className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-md bg-surface-raised border border-border text-xs font-medium text-foreground hover:border-danger/60 hover:bg-danger-subtle hover:text-danger-text transition-colors cursor-pointer disabled:opacity-50"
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
