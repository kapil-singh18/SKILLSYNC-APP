import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Compass,
  FolderKanban,
  Map,
  Search,
  User,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { globalSearchApi } from '../../api/search';
import { Avatar, Badge, IconButton, Skeleton } from '../ui';

const GROUP_META = [
  { key: 'people', label: 'People', icon: User },
  { key: 'projects', label: 'Projects', icon: FolderKanban },
  { key: 'opportunities', label: 'Opportunities', icon: Compass },
  { key: 'roadmaps', label: 'Roadmaps', icon: Map },
  { key: 'saved', label: 'Saved jobs', icon: Bookmark },
];

function isEditableElement(el) {
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    Boolean(el.isContentEditable)
  );
}

function getItemTitle(type, item) {
  if (type === 'people') return item.name;
  return item.title;
}

function getItemSubtitle(type, item) {
  switch (type) {
    case 'people':
      return item.headline || item.role || '';
    case 'projects':
      return `${item.memberCount || 0} member${item.memberCount === 1 ? '' : 's'} · ${item.status}`;
    case 'opportunities':
      return [item.organization, item.workMode].filter(Boolean).join(' · ');
    case 'roadmaps':
      return `${item.goal} · ${item.percent ?? 0}%`;
    case 'saved':
      return [item.company, item.location].filter(Boolean).join(' · ');
    default:
      return '';
  }
}

export function GlobalSearch() {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const desktopInputRef = useRef(null);
  const mobileInputRef = useRef(null);
  const abortRef = useRef(null);
  const debounceRef = useRef(null);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const cancelPendingRequest = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const closePanel = useCallback(() => {
    cancelPendingRequest();
    setOpen(false);
    setMobileOpen(false);
    setActiveIndex(-1);
  }, [cancelPendingRequest]);

  const executeSearch = useCallback(
    async (rawText) => {
      const trimmed = rawText.trim();
      if (trimmed.length < 2) {
        setLoading(false);
        setError('');
        setResults(null);
        setActiveIndex(-1);
        return;
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError('');

      try {
        const data = await globalSearchApi(
          { q: trimmed, limit: 5 },
          controller.signal,
        );
        if (abortRef.current !== controller) return;
        setResults(data?.results || null);
        setLoading(false);
        setActiveIndex(-1);
      } catch (err) {
        if (
          err?.name === 'AbortError' ||
          err?.name === 'CanceledError' ||
          err?.code === 'ERR_CANCELED'
        ) {
          return;
        }
        setLoading(false);
        setError(err?.message || 'Search could not be completed.');
      }
    },
    [],
  );

  const handleQueryChange = useCallback(
    (nextValue) => {
      setQuery(nextValue);
      setOpen(true);
      cancelPendingRequest();

      const trimmed = nextValue.trim();
      if (trimmed.length < 2) {
        setLoading(false);
        setError('');
        setResults(null);
        setActiveIndex(-1);
        return;
      }

      setLoading(true);
      setError('');
      debounceRef.current = setTimeout(() => {
        executeSearch(nextValue);
      }, 300);
    },
    [cancelPendingRequest, executeSearch],
  );

  // Global "/" shortcut to focus top bar search
  useEffect(() => {
    const onGlobalKeyDown = (event) => {
      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableElement(document.activeElement)
      ) {
        event.preventDefault();
        if (window.innerWidth < 768) {
          setMobileOpen(true);
          setOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 0);
        } else {
          setOpen(true);
          desktopInputRef.current?.focus();
        }
      }
    };
    document.addEventListener('keydown', onGlobalKeyDown);
    return () => document.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  // Outside click dismiss for desktop dropdown
  useEffect(() => {
    if (!open || mobileOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        closePanel();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open, mobileOpen, closePanel]);

  // Cleanup timers & pending requests on unmount
  useEffect(() => {
    return () => cancelPendingRequest();
  }, [cancelPendingRequest]);

  const flatItems = useMemo(() => {
    if (!results) return [];
    const list = [];
    for (const group of GROUP_META) {
      const items = results[group.key]?.items || [];
      for (const item of items) {
        list.push({
          key: `${group.key}:${item.id}`,
          type: group.key,
          item,
          link: item.link,
        });
      }
    }
    return list;
  }, [results]);

  const hasAnyPartial = useMemo(
    () =>
      Boolean(
        results &&
          GROUP_META.some((group) => Boolean(results[group.key]?.partial)),
      ),
    [results],
  );

  const handleSelectLink = useCallback(
    (link) => {
      closePanel();
      if (link && link.startsWith('/')) {
        navigate(link);
      }
    },
    [closePanel, navigate],
  );

  const handleInputKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePanel();
      event.currentTarget.blur();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (flatItems.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (flatItems.length === 0) return;
      setActiveIndex((prev) =>
        prev <= 0 ? flatItems.length - 1 : prev - 1,
      );
      return;
    }

    if (event.key === 'Enter' && activeIndex >= 0 && flatItems[activeIndex]) {
      event.preventDefault();
      handleSelectLink(flatItems[activeIndex].link);
    }
  };

  const renderResultsBody = () => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return (
        <p className="px-4 py-6 text-sm text-muted text-center">
          Type at least 2 characters to search people, projects, opportunities, roadmaps, and saved jobs.
        </p>
      );
    }

    if (loading) {
      return (
        <div className="p-4 flex flex-col gap-3" aria-label="Searching">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-4 w-28 mt-1" />
          <Skeleton className="h-10 w-full" />
        </div>
      );
    }

    if (error) {
      return (
        <div className="px-4 py-6 flex flex-col items-center text-center gap-2">
          <AlertCircle className="h-5 w-5 text-danger-text" aria-hidden="true" />
          <p className="text-sm text-foreground font-medium">Search failed</p>
          <p className="text-xs text-muted">{error}</p>
        </div>
      );
    }

    if (!results || (flatItems.length === 0 && !hasAnyPartial)) {
      return (
        <p className="px-4 py-6 text-sm text-muted text-center">
          No matches found for &ldquo;{trimmed}&rdquo;.
        </p>
      );
    }

    let runningOffset = 0;

    return (
      <div className="py-2 flex flex-col gap-2 max-h-[65vh] overflow-y-auto">
        {GROUP_META.map((group) => {
          const groupData = results[group.key];
          if (!groupData) return null;
          const items = groupData.items || [];
          const partial = Boolean(groupData.partial);
          if (items.length === 0 && !partial) return null;

          const Icon = group.icon;
          const groupStart = runningOffset;
          runningOffset += items.length;

          return (
            <div key={group.key} className="px-2">
              <div className="px-2 py-1 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{group.label}</span>
                </span>
                {partial ? (
                  <span className="text-xs text-warning-foreground">
                    Temporarily unavailable
                  </span>
                ) : (
                  <Badge variant="neutral" className="font-mono tabular-nums">
                    {items.length}
                  </Badge>
                )}
              </div>

              {items.length > 0 && (
                <ul role="listbox" aria-label={group.label} className="flex flex-col gap-0.5">
                  {items.map((item, idx) => {
                    const flatIdx = groupStart + idx;
                    const isActive = flatIdx === activeIndex;
                    const subtitle = getItemSubtitle(group.key, item);
                    return (
                      <li key={item.id} role="option" aria-selected={isActive}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={() => handleSelectLink(item.link)}
                          className={`w-full text-left px-2.5 py-2 rounded-md flex items-center gap-2.5 transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-accent-subtle text-accent-text'
                              : 'text-foreground hover:bg-surface'
                          }`}
                        >
                          {group.key === 'people' ? (
                            <Avatar
                              src={item.avatarUrl || ''}
                              name={item.name}
                              size="xs"
                            />
                          ) : (
                            <span className="h-7 w-7 rounded-md bg-surface border border-border-subtle flex items-center justify-center shrink-0 text-muted">
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          )}
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-medium truncate">
                              {getItemTitle(group.key, item)}
                            </span>
                            {subtitle && (
                              <span className="block text-xs text-muted truncate">
                                {subtitle}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div ref={containerRef} className="relative flex items-center">
      {/* Desktop inline top-bar search */}
      <div className="hidden md:block relative w-72 lg:w-96">
        <Search
          className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={desktopInputRef}
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => handleQueryChange(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder="Search SkillSync..."
          aria-label="Search SkillSync"
          aria-expanded={open}
          autoComplete="off"
          className="w-full h-10 pl-9 pr-14 rounded-md border border-border bg-surface text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              setResults(null);
              setError('');
              setLoading(false);
              desktopInputRef.current?.focus();
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground cursor-pointer p-1"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : (
          <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] font-mono text-muted border border-border rounded bg-surface-raised pointer-events-none">
            /
          </kbd>
        )}

        {open && !mobileOpen && (
          <div className="absolute left-0 right-0 top-full mt-2 rounded-lg border border-border bg-surface-raised shadow-lg z-50">
            {renderResultsBody()}
          </div>
        )}
      </div>

      {/* Mobile trigger */}
      <IconButton
        aria-label="Search SkillSync"
        className="md:hidden"
        onClick={() => {
          setMobileOpen(true);
          setOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 0);
        }}
      >
        <Search className="h-5 w-5" aria-hidden="true" />
      </IconButton>

      {/* Mobile full-width overlay */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search SkillSync"
          className="fixed inset-0 z-50 bg-background flex flex-col md:hidden"
        >
          <div className="h-16 px-4 border-b border-border-subtle flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={mobileInputRef}
                type="search"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Search SkillSync..."
                aria-label="Search SkillSync"
                autoComplete="off"
                className="w-full h-10 pl-9 pr-8 rounded-md border border-border bg-surface text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
            <IconButton aria-label="Close search" onClick={closePanel}>
              <X className="h-5 w-5" aria-hidden="true" />
            </IconButton>
          </div>
          <div className="flex-1 overflow-y-auto p-2">{renderResultsBody()}</div>
        </div>
      )}
    </div>
  );
}
