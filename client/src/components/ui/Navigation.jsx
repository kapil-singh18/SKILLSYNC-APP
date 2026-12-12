import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

/**
 * Accessible pagination control with tabular page numbers.
 */
export function Pagination({
  page = 1,
  totalPages = 1,
  onPageChange,
  className = '',
}) {
  if (totalPages <= 1) return null;

  const pages = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, page + 2);
  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }

  return (
    <nav
      aria-label="Pagination"
      className={`flex items-center justify-between gap-2 ${className}`}
    >
      <Button
        variant="secondary"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange?.(page - 1)}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        <span>Previous</span>
      </Button>

      <div className="flex items-center gap-1">
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onPageChange?.(p)}
            className={`min-h-[40px] min-w-[40px] px-3 rounded-md text-sm font-mono tabular-nums transition-colors cursor-pointer ${
              p === page
                ? 'bg-accent text-accent-foreground font-semibold'
                : 'text-muted hover:text-foreground hover:bg-surface'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <Button
        variant="secondary"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange?.(page + 1)}
      >
        <span>Next</span>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </nav>
  );
}

/**
 * Standardized top page header for workspace screens.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  action = null,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-border-subtle ${className}`}
    >
      <div className="flex flex-col gap-1.5 max-w-2xl">
        {eyebrow && (
          <span className="text-xs font-medium text-accent-text tracking-wide">
            {eyebrow}
          </span>
        )}
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        {description && (
          <p className="text-sm sm:text-base text-muted leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
