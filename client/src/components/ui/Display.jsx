import { useState } from 'react';

const BADGE_VARIANTS = {
  neutral: 'bg-surface border-border text-muted',
  accent: 'bg-accent-subtle border-transparent text-accent-text',
  success: 'bg-success-subtle border-transparent text-success-foreground',
  warning: 'bg-warning-subtle border-transparent text-warning-foreground',
  danger: 'bg-danger-subtle border-transparent text-danger-text',
};

/**
 * Semantic status indicator badge.
 * @param {{
 *  variant?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger',
 *  className?: string,
 *  children: import('react').ReactNode,
 * }} props
 */
export function Badge({ variant = 'neutral', className = '', children }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral} ${className}`}
    >
      {children}
    </span>
  );
}

const AVATAR_SIZES = {
  xs: 'h-7 w-7 text-xs',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-lg',
};

function getInitials(name) {
  if (!name || typeof name !== 'string') return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * User avatar with automatic initials fallback when src is missing or fails to load.
 */
export function Avatar({ src, name = '', alt, size = 'md', className = '' }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden bg-surface-raised border border-border text-foreground font-display font-semibold shrink-0 select-none ${AVATAR_SIZES[size] || AVATAR_SIZES.md} ${className}`}
      aria-label={alt || name || 'User avatar'}
    >
      {showImage ? (
        <img
          src={src}
          alt={alt || name}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{getInitials(name)}</span>
      )}
    </span>
  );
}

/**
 * Single-elevation surface container.
 */
export function Card({
  variant = 'default',
  className = '',
  children,
  ...rest
}) {
  const variantClasses =
    variant === 'interactive'
      ? 'bg-surface border border-border hover:border-muted/50 transition-colors duration-150'
      : variant === 'raised'
        ? 'bg-surface-raised border border-border shadow-sm'
        : 'bg-surface border border-border';

  return (
    <div
      className={`rounded-lg ${variantClasses} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className = '', children }) {
  return <div className={`px-6 pt-6 pb-3 flex flex-col gap-1 ${className}`}>{children}</div>;
}

export function CardTitle({ className = '', children }) {
  return (
    <h3 className={`font-display text-lg font-semibold text-foreground tracking-tight ${className}`}>
      {children}
    </h3>
  );
}

export function CardDescription({ className = '', children }) {
  return <p className={`text-sm text-muted ${className}`}>{children}</p>;
}

export function CardContent({ className = '', children }) {
  return <div className={`px-6 py-3 ${className}`}>{children}</div>;
}

export function CardFooter({ className = '', children }) {
  return (
    <div className={`px-6 pt-3 pb-6 flex items-center justify-between gap-4 ${className}`}>
      {children}
    </div>
  );
}

/**
 * Accessible horizontal progress indicator.
 */
export function ProgressBar({
  value = 0,
  max = 100,
  label,
  showValue = false,
  className = '',
}) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const percent = Math.round((clamped / safeMax) * 100);

  return (
    <div className={`flex flex-col gap-1.5 w-full ${className}`}>
      {(label || showValue) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label && <span className="text-muted font-medium">{label}</span>}
          {showValue && (
            <span className="text-foreground font-mono tabular-nums">{percent}%</span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label || 'Progress'}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        className="h-2 w-full rounded-full bg-surface-raised border border-border-subtle overflow-hidden"
      >
        <div
          className="h-full rounded-full bg-accent transition-transform duration-200 origin-left"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
