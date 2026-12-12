import { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, Plus, Search, Trash2 } from 'lucide-react';
import { suggestSkillsApi } from '../../api/profile';
import { Badge, Button, Modal, Select } from '../ui';

const LEVEL_OPTIONS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const MAX_SKILLS = 25;
const MAX_SKILL_LENGTH = 40;

export function SkillEditor({
  value = [],
  onChange,
  error,
  disabled = false,
}) {
  const inputId = useId();
  const containerRef = useRef(null);

  const [query, setQuery] = useState('');
  const [newLevel, setNewLevel] = useState('intermediate');
  const [suggestions, setSuggestions] = useState([]);
  const [openSuggestions, setOpenSuggestions] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [localError, setLocalError] = useState('');
  const [pendingLevelChange, setPendingLevelChange] = useState(null);

  const atLimit = value.length >= MAX_SKILLS;
  const displayError = error || localError;

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const res = await suggestSkillsApi(trimmed);
        if (!cancelled) {
          const existingNames = new Set(
            value.map((s) => s.name.trim().toLowerCase()),
          );
          const filtered = (res?.skills || []).filter(
            (item) => !existingNames.has(item.name.trim().toLowerCase()),
          );
          setSuggestions(filtered);
          setOpenSuggestions(true);
          setActiveIndex(-1);
        }
      } catch {
        if (!cancelled) {
          setSuggestions([]);
          setOpenSuggestions(false);
        }
      } finally {
        if (!cancelled) {
          setLoadingSuggestions(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, value]);

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setOpenSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const addSkill = (rawName, level = newLevel) => {
    const cleaned = rawName.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;

    if (atLimit) {
      setLocalError(`You can add up to ${MAX_SKILLS} skills.`);
      return;
    }

    if (cleaned.length > MAX_SKILL_LENGTH) {
      setLocalError(`Skill names must be ${MAX_SKILL_LENGTH} characters or fewer.`);
      return;
    }

    if (!/[a-zA-Z0-9]/.test(cleaned)) {
      setLocalError('Skill name must contain letters or numbers.');
      return;
    }

    const exists = value.some(
      (s) => s.name.trim().toLowerCase() === cleaned.toLowerCase(),
    );
    if (exists) {
      setLocalError(`"${cleaned}" is already in your skill list.`);
      setQuery('');
      setOpenSuggestions(false);
      return;
    }

    setLocalError('');
    setQuery('');
    setSuggestions([]);
    setOpenSuggestions(false);
    onChange?.([
      ...value,
      {
        name: cleaned,
        level,
        verified: false,
        verifiedAt: null,
      },
    ]);
  };

  const applyLevelChange = (idx, nextLevel) => {
    onChange?.(
      value.map((item, i) =>
        i === idx
          ? {
              ...item,
              level: nextLevel,
              verified: false,
              verifiedAt: null,
            }
          : item,
      ),
    );
  };

  const handleLevelChange = (idx, nextLevel) => {
    if (disabled) return;
    const target = value[idx];
    if (!target || target.level === nextLevel) return;

    if (target.verified) {
      setPendingLevelChange({
        idx,
        skillName: target.name,
        currentLevel: target.level,
        nextLevel,
      });
      return;
    }

    onChange?.(
      value.map((item, i) => (i === idx ? { ...item, level: nextLevel } : item)),
    );
  };

  const handleRemove = (idx) => {
    if (disabled) return;
    setLocalError('');
    onChange?.(value.filter((_, i) => i !== idx));
  };

  const handleKeyDown = (event) => {
    if (openSuggestions && suggestions.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex(
          (prev) => (prev - 1 + suggestions.length) % suggestions.length,
        );
        return;
      }
      if (event.key === 'Escape') {
        setOpenSuggestions(false);
        return;
      }
      if (event.key === 'Enter' && activeIndex >= 0) {
        event.preventDefault();
        addSkill(suggestions[activeIndex].name);
        return;
      }
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      addSkill(query);
    }
  };

  return (
    <div ref={containerRef} className="flex flex-col gap-3 w-full">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-medium text-foreground">
          Skills
        </label>
        <span className="text-xs font-mono tabular-nums text-muted">
          {value.length}/{MAX_SKILLS}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-muted pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id={inputId}
            type="text"
            value={query}
            disabled={disabled || atLimit}
            placeholder={
              atLimit
                ? `Maximum of ${MAX_SKILLS} skills reached`
                : 'Search skills (e.g. TypeScript, System Design)'
            }
            onChange={(e) => {
              const nextQuery = e.target.value;
              setQuery(nextQuery);
              if (nextQuery.trim().length < 2) {
                setSuggestions([]);
                setOpenSuggestions(false);
                setLoadingSuggestions(false);
              }
              if (localError) setLocalError('');
            }}
            onFocus={() => {
              if (suggestions.length > 0) setOpenSuggestions(true);
            }}
            onKeyDown={handleKeyDown}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={openSuggestions && suggestions.length > 0}
            className={`w-full min-h-[42px] rounded-md bg-surface-raised border text-sm text-foreground placeholder:text-muted pl-9 pr-3.5 py-2 transition-colors duration-150 focus:outline-none focus:border-accent disabled:opacity-50 disabled:cursor-not-allowed ${
              displayError ? 'border-danger' : 'border-border'
            }`}
          />

          {openSuggestions && (suggestions.length > 0 || loadingSuggestions) && (
            <ul
              role="listbox"
              aria-label="Suggested skills"
              className="absolute left-0 right-0 top-full mt-1.5 max-h-60 overflow-y-auto rounded-md bg-surface-raised border border-border shadow-md py-1 z-30"
            >
              {loadingSuggestions && suggestions.length === 0 ? (
                <li className="px-3.5 py-2 text-xs text-muted">
                  Searching catalog...
                </li>
              ) : (
                suggestions.map((item, idx) => (
                  <li key={item.id || item.key}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={idx === activeIndex}
                      onClick={() => addSkill(item.name)}
                      className={`w-full min-h-[38px] px-3.5 py-2 text-left text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        idx === activeIndex
                          ? 'bg-accent-subtle text-accent-text'
                          : 'text-foreground hover:bg-surface'
                      }`}
                    >
                      <span>{item.name}</span>
                      <span className="text-xs text-muted">Add</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>

        <div className="sm:w-40 shrink-0">
          <Select
            aria-label="Skill proficiency level"
            value={newLevel}
            disabled={disabled || atLimit}
            options={LEVEL_OPTIONS}
            onChange={(e) => setNewLevel(e.target.value)}
          />
        </div>

        <Button
          type="button"
          variant="secondary"
          disabled={disabled || atLimit || !query.trim()}
          onClick={() => addSkill(query)}
          className="shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add skill</span>
        </Button>
      </div>

      {displayError && (
        <p className="text-xs text-danger-text" role="alert">
          {displayError}
        </p>
      )}

      {value.length > 0 ? (
        <div className="flex flex-col divide-y divide-border-subtle rounded-lg border border-border bg-surface-raised">
          {value.map((skill, idx) => (
            <div
              key={skill.key || skill.name}
              className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="text-sm font-medium text-foreground truncate">
                  {skill.name}
                </span>
                {skill.verified && (
                  <Badge variant="success">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Verified by assessment</span>
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="w-36">
                  <Select
                    aria-label={`Proficiency level for ${skill.name}`}
                    value={skill.level}
                    disabled={disabled}
                    options={LEVEL_OPTIONS}
                    onChange={(e) => handleLevelChange(idx, e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Remove ${skill.name}`}
                  onClick={() => handleRemove(idx)}
                  className="inline-flex items-center justify-center h-[42px] w-[42px] rounded-md border border-border bg-surface text-muted hover:text-danger-text hover:border-danger/60 hover:bg-danger-subtle transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">
          Start typing to pick from the catalog or add any skill manually. Verified badges are earned through skill assessments.
        </p>
      )}

      <Modal
        open={Boolean(pendingLevelChange)}
        onClose={() => setPendingLevelChange(null)}
        title="Remove skill verification?"
        description="Changing the proficiency level of a verified skill clears its verification status."
        size="sm"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setPendingLevelChange(null)}
            >
              Keep current level
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                if (pendingLevelChange) {
                  applyLevelChange(
                    pendingLevelChange.idx,
                    pendingLevelChange.nextLevel,
                  );
                  setPendingLevelChange(null);
                }
              }}
            >
              Change level
            </Button>
          </>
        }
      >
        {pendingLevelChange && (
          <p className="text-sm text-muted leading-relaxed">
            Changing <span className="font-medium text-foreground">{pendingLevelChange.skillName}</span>{' '}
            from <span className="capitalize font-medium text-foreground">{pendingLevelChange.currentLevel}</span>{' '}
            to <span className="capitalize font-medium text-foreground">{pendingLevelChange.nextLevel}</span>{' '}
            removes its <span className="font-medium text-foreground">Verified by assessment</span> status
            when you save. You will need to pass an assessment at the new level to verify it again.
          </p>
        )}
      </Modal>
    </div>
  );
}
