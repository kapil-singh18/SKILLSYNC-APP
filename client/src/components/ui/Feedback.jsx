import { AlertCircle, CheckCircle2, Info, Loader2, X, AlertTriangle } from 'lucide-react';
import { useToastStore } from '../../store/toastStore';
import { Button, IconButton } from './Button';

/**
 * Skeleton placeholder block for loading states.
 */
export function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-surface-raised ${className}`}
    />
  );
}

/**
 * Multi-line text skeleton.
 */
export function SkeletonText({ lines = 3, className = '' }) {
  return (
    <div className={`flex flex-col gap-2.5 ${className}`} aria-hidden="true">
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          className={`h-4 ${idx === lines - 1 ? 'w-2/3' : 'w-full'}`}
        />
      ))}
    </div>
  );
}

/**
 * Accessible loading spinner.
 */
export function Spinner({ size = 'md', label = 'Loading', className = '' }) {
  const sizeClass = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-8 w-8' : 'h-6 w-6';
  return (
    <span
      role="status"
      aria-label={label}
      className={`inline-flex items-center justify-center text-accent-text ${className}`}
    >
      <Loader2 className={`${sizeClass} animate-spin`} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * Clean empty state container with optional icon and single primary action.
 */
export function EmptyState({
  icon = null,
  title,
  description,
  action = null,
  className = '',
}) {
  return (
    <div
      className={`rounded-xl bg-surface border border-border px-6 py-14 flex flex-col items-center justify-center text-center gap-4 ${className}`}
    >
      {icon && (
        <div
          className="h-12 w-12 rounded-lg bg-surface-raised border border-border flex items-center justify-center text-muted"
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <div className="flex flex-col gap-1.5 max-w-md">
        <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
        {description && <p className="text-sm text-muted leading-relaxed">{description}</p>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

/**
 * Accessible error state container with optional retry action.
 */
export function ErrorState({
  title = 'Something went wrong',
  description = 'We could not load this view right now. Please try again.',
  onRetry,
  retryLabel = 'Try again',
  className = '',
}) {
  return (
    <div
      role="alert"
      className={`rounded-xl bg-surface border border-border px-6 py-12 flex flex-col items-center justify-center text-center gap-4 ${className}`}
    >
      <div
        className="h-12 w-12 rounded-lg bg-danger-subtle flex items-center justify-center text-danger-text"
        aria-hidden="true"
      >
        <AlertCircle className="h-6 w-6" />
      </div>
      <div className="flex flex-col gap-1.5 max-w-md">
        <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
        <p className="text-sm text-muted leading-relaxed">{description}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

const TOAST_ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const TOAST_ACCENTS = {
  success: 'text-success-foreground',
  error: 'text-danger-text',
  warning: 'text-warning-foreground',
  info: 'text-accent-text',
};

/**
 * Global toast notification viewport wired to toastStore.
 */
export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-full max-w-sm pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const Icon = TOAST_ICONS[toast.variant] || Info;
        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto rounded-lg bg-surface-raised border border-border shadow-md p-4 flex items-start gap-3"
          >
            <Icon
              className={`h-5 w-5 shrink-0 mt-0.5 ${TOAST_ACCENTS[toast.variant] || TOAST_ACCENTS.info}`}
              aria-hidden="true"
            />
            <div className="flex-1 min-w-0">
              {toast.title && (
                <p className="text-sm font-medium text-foreground">{toast.title}</p>
              )}
              {toast.description && (
                <p className="text-xs text-muted mt-0.5 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <IconButton
              aria-label="Dismiss notification"
              size="sm"
              onClick={() => dismissToast(toast.id)}
              className="-mr-1.5 -mt-1.5"
            >
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        );
      })}
    </div>
  );
}
