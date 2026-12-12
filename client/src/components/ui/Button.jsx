import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-accent text-accent-foreground hover:bg-accent-hover shadow-sm',
  secondary:
    'bg-surface-raised text-foreground border border-border hover:bg-surface',
  ghost:
    'bg-transparent text-muted hover:text-foreground hover:bg-surface',
  danger:
    'bg-danger text-danger-foreground hover:bg-danger-hover shadow-sm',
};

const SIZE_CLASSES = {
  sm: 'min-h-[40px] px-3.5 py-2 text-sm gap-1.5',
  md: 'min-h-[40px] px-4 py-2 text-sm gap-2',
  lg: 'min-h-[44px] px-6 py-2.5 text-base gap-2',
};

const ICON_SIZE_CLASSES = {
  sm: 'min-h-[40px] min-w-[40px] h-10 w-10',
  md: 'min-h-[40px] min-w-[40px] h-10 w-10',
  lg: 'min-h-[44px] min-w-[44px] h-11 w-11',
};

/**
 * Primary action & control button.
 * @param {{
 *  variant?: 'primary' | 'secondary' | 'ghost' | 'danger',
 *  size?: 'sm' | 'md' | 'lg',
 *  loading?: boolean,
 *  disabled?: boolean,
 *  type?: 'button' | 'submit' | 'reset',
 *  className?: string,
 *  children: import('react').ReactNode,
 * }} props
 */
export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    type = 'button',
    className = '',
    children,
    ...rest
  },
  ref,
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
});

/**
 * Square icon-only button with required accessible label.
 * @param {{
 *  'aria-label': string,
 *  variant?: 'primary' | 'secondary' | 'ghost' | 'danger',
 *  size?: 'sm' | 'md' | 'lg',
 *  loading?: boolean,
 *  disabled?: boolean,
 *  type?: 'button' | 'submit' | 'reset',
 *  className?: string,
 *  children: import('react').ReactNode,
 * }} props
 */
export const IconButton = forwardRef(function IconButton(
  {
    variant = 'ghost',
    size = 'md',
    loading = false,
    disabled = false,
    type = 'button',
    className = '',
    children,
    ...rest
  },
  ref,
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center rounded-md shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.ghost} ${ICON_SIZE_CLASSES[size] || ICON_SIZE_CLASSES.md} ${className}`}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        children
      )}
    </button>
  );
});
