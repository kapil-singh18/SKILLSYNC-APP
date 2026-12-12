import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';

/**
 * Accessible modal dialog with Escape & backdrop dismissal.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const prevActive = document.activeElement;
    panelRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (prevActive instanceof HTMLElement) {
        prevActive.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  const sizeClass =
    size === 'sm' ? 'max-w-md' : size === 'lg' ? 'max-w-2xl' : 'max-w-lg';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        className={`w-full ${sizeClass} rounded-xl bg-surface-raised border border-border shadow-lg focus:outline-none`}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-border-subtle">
          <div className="flex flex-col gap-1">
            {title && (
              <h2 id={titleId} className="font-display text-lg font-semibold text-foreground">
                {title}
              </h2>
            )}
            {description && (
              <p id={descriptionId} className="text-sm text-muted">
                {description}
              </p>
            )}
          </div>
          <IconButton aria-label="Close modal" onClick={onClose} size="sm">
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer && (
          <div className="px-6 py-4 border-t border-border-subtle flex items-center justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Accessible slide-in drawer panel from left or right edge.
 */
export function Drawer({
  open,
  onClose,
  side = 'left',
  title,
  children,
  className = '',
}) {
  const titleId = useId();
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    panelRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const sideClasses =
    side === 'right'
      ? 'right-0 border-l border-border'
      : 'left-0 border-r border-border';

  return (
    <div
      className="fixed inset-0 z-50 bg-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={`fixed top-0 bottom-0 w-72 max-w-[85vw] bg-surface-raised shadow-lg flex flex-col focus:outline-none ${sideClasses} ${className}`}
      >
        <div className="flex items-center justify-between gap-3 px-4 h-16 border-b border-border-subtle shrink-0">
          {title ? (
            <span id={titleId} className="font-display font-semibold text-foreground">
              {title}
            </span>
          ) : (
            <span />
          )}
          <IconButton aria-label="Close drawer" onClick={onClose} size="sm">
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/**
 * Accessible dropdown menu triggered by a custom element.
 */
export function Dropdown({ trigger, items = [], align = 'right' }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <div
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {trigger}
      </div>
      {open && (
        <div
          role="menu"
          className={`absolute top-full mt-2 min-w-48 rounded-md bg-surface-raised border border-border shadow-md py-1.5 z-40 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {items.map((item) => (
            <button
              key={item.id || item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onClick?.();
              }}
              className={`w-full min-h-[40px] px-3.5 py-2 text-left text-sm flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50 ${
                item.danger
                  ? 'text-danger-text hover:bg-danger-subtle'
                  : 'text-foreground hover:bg-surface'
              }`}
            >
              {item.icon && <span className="shrink-0" aria-hidden="true">{item.icon}</span>}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Accessible horizontal tabs with keyboard arrow support.
 */
export function Tabs({ items = [], value, onChange, className = '' }) {
  const baseId = useId();
  const activeIndex = Math.max(
    items.findIndex((item) => item.value === value),
    0,
  );

  const handleKeyDown = (event, index) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const dir = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (index + dir + items.length) % items.length;
    onChange?.(items[nextIndex].value);
  };

  const activeItem = items[activeIndex];

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      <div
        role="tablist"
        className="inline-flex items-center gap-1 p-1 rounded-md bg-surface border border-border self-start overflow-x-auto max-w-full"
      >
        {items.map((item, idx) => {
          const isSelected = item.value === activeItem?.value;
          return (
            <button
              key={item.value}
              id={`${baseId}-tab-${item.value}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${item.value}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange?.(item.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-sm text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                isSelected
                  ? 'bg-surface-raised text-foreground shadow-sm'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {activeItem?.content && (
        <div
          id={`${baseId}-panel-${activeItem.value}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.value}`}
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}

/**
 * Hover and keyboard focus tooltip.
 */
export function Tooltip({ content, side = 'top', children, className = '' }) {
  const [visible, setVisible] = useState(false);
  const tooltipId = useId();

  if (!content) return children;

  const sideClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      aria-describedby={visible ? tooltipId : undefined}
    >
      {children}
      {visible && (
        <span
          id={tooltipId}
          role="tooltip"
          className={`pointer-events-none absolute z-50 px-2.5 py-1.5 rounded-sm bg-surface-raised border border-border text-xs font-medium text-foreground shadow-md whitespace-nowrap ${sideClasses[side] || sideClasses.top}`}
        >
          {content}
        </span>
      )}
    </span>
  );
}
