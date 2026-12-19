import { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  ChevronsUpDown,
  HelpCircle,
  LogOut,
  Mail,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUiStore } from '../../store/uiStore';
import { Avatar } from '../ui';

const SUPPORT_EMAIL = String(import.meta.env.VITE_SUPPORT_EMAIL || '').trim();

function formatRoleLabel(role) {
  if (role === 'admin') return 'Admin';
  if (role === 'mentor') return 'Mentor';
  return 'Learner';
}

/**
 * Claude-style sidebar footer user menu.
 * Exact order: muted email header, Settings, Appearance (inline Light/Dark switch),
 * Help submenu (Take the product tour, Terms, Privacy, optional Contact support),
 * divider, Log out.
 */
export function SidebarUserMenu({
  user,
  collapsed = false,
  onLogout,
  onNavigate,
}) {
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const helpButtonRef = useRef(null);
  const helpMenuRef = useRef(null);
  const lastHelpHoverAtRef = useRef(0);
  const helpCloseTimerRef = useRef(null);

  const navigate = useNavigate();
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const setTourOpen = useUiStore((s) => s.setTourOpen);

  useEffect(() => () => {
    if (helpCloseTimerRef.current) clearTimeout(helpCloseTimerRef.current);
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setHelpOpen(false);
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (helpOpen) {
          setHelpOpen(false);
          helpButtonRef.current?.focus();
        } else {
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, helpOpen]);

  useEffect(() => {
    if (!open) return;
    const first = menuRef.current?.querySelector(
      '[role="menuitem"]:not([disabled]), [role="radio"]:not([disabled])',
    );
    first?.focus();
  }, [open]);

  if (!user) return null;

  const getMainFocusables = () =>
    Array.from(
      menuRef.current?.querySelectorAll(
        ':scope > [role="menuitem"]:not([disabled]), :scope [data-menu-focusable="true"]',
      ) || [],
    );

  const handleMenuKeyDown = (event) => {
    const items = getMainFocusables();
    const index = items.indexOf(document.activeElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (items.length > 0) {
        items[(index + 1) % items.length].focus();
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (items.length > 0) {
        items[(index - 1 + items.length) % items.length].focus();
      }
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (
      event.key === 'ArrowRight' &&
      document.activeElement === helpButtonRef.current
    ) {
      event.preventDefault();
      setHelpOpen(true);
      requestAnimationFrame(() => {
        helpMenuRef.current?.querySelector('[role="menuitem"]')?.focus();
      });
    } else if (
      event.key === 'ArrowLeft' &&
      helpOpen &&
      helpMenuRef.current?.contains(document.activeElement)
    ) {
      event.preventDefault();
      setHelpOpen(false);
      helpButtonRef.current?.focus();
    }
  };

  const closeAndNavigate = (path) => {
    setHelpOpen(false);
    setOpen(false);
    onNavigate?.();
    navigate(path);
  };

  const roleLabel = formatRoleLabel(user.role);

  return (
    <div ref={containerRef} className="relative p-2.5 border-t border-border-subtle shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`User menu for ${user.name}`}
        onClick={() => {
          setHelpOpen(false);
          setOpen((prev) => !prev);
        }}
        className={`w-full flex items-center gap-2.5 rounded-lg p-2 min-h-[48px] text-left transition-colors duration-150 hover:bg-surface-raised cursor-pointer ${
          collapsed ? 'justify-center' : ''
        }`}
      >
        <Avatar src={user.avatarUrl || ''} name={user.name} size="sm" />
        {!collapsed && (
          <>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-foreground truncate">
                {user.name}
              </div>
              <div className="text-xs text-muted truncate">{roleLabel}</div>
            </div>
            <ChevronsUpDown className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
          </>
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="User menu"
          onKeyDown={handleMenuKeyDown}
          className={`absolute z-50 w-64 rounded-xl border border-border bg-surface-raised shadow-lg py-1.5 flex flex-col ${
            collapsed
              ? 'left-full bottom-2 ml-2'
              : 'bottom-full left-2.5 right-2.5 w-auto min-w-[232px] mb-2'
          }`}
        >
          {/* 1. Muted email header */}
          <div className="px-3 py-2 text-xs text-muted truncate select-text">
            {user.email}
          </div>

          {/* 2. Settings */}
          <button
            type="button"
            role="menuitem"
            onClick={() => closeAndNavigate('/settings')}
            className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-sm text-foreground hover:bg-surface transition-colors duration-150 cursor-pointer text-left"
          >
            <Settings className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
            <span className="flex-1">Settings</span>
          </button>

          {/* 3. Appearance — inline Light / Dark segmented switch */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 min-h-[38px] text-sm text-foreground">
            <span>Appearance</span>
            <div
              role="radiogroup"
              aria-label="Appearance theme"
              className="inline-flex items-center rounded-md border border-border bg-surface p-0.5"
            >
              <button
                type="button"
                role="radio"
                data-menu-focusable="true"
                aria-checked={theme === 'light'}
                aria-label="Light theme"
                onClick={() => setTheme('light')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  theme === 'light'
                    ? 'bg-surface-raised text-foreground shadow-sm'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                role="radio"
                data-menu-focusable="true"
                aria-checked={theme === 'dark'}
                aria-label="Dark theme"
                onClick={() => setTheme('dark')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-surface-raised text-foreground shadow-sm'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          {/* 4. Help submenu */}
          <div
            className="relative"
            onMouseEnter={() => {
              if (helpCloseTimerRef.current) {
                clearTimeout(helpCloseTimerRef.current);
                helpCloseTimerRef.current = null;
              }
              if (!helpOpen) {
                lastHelpHoverAtRef.current = Date.now();
                setHelpOpen(true);
              }
            }}
            onMouseLeave={() => {
              if (helpCloseTimerRef.current) clearTimeout(helpCloseTimerRef.current);
              helpCloseTimerRef.current = setTimeout(() => {
                setHelpOpen(false);
                helpCloseTimerRef.current = null;
              }, 120);
            }}
          >
            <button
              ref={helpButtonRef}
              type="button"
              role="menuitem"
              data-menu-focusable="true"
              aria-haspopup="menu"
              aria-expanded={helpOpen}
              onClick={() => {
                if (helpOpen && Date.now() - lastHelpHoverAtRef.current < 350) {
                  return;
                }
                setHelpOpen((prev) => !prev);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-sm text-foreground hover:bg-surface transition-colors duration-150 cursor-pointer text-left"
            >
              <HelpCircle className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
              <span className="flex-1">Help</span>
              <ChevronRight className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
            </button>

            {helpOpen && (
              <div className="z-50 sm:absolute sm:left-full sm:bottom-0 sm:pl-1">
                <div
                  ref={helpMenuRef}
                  role="menu"
                  aria-label="Help options"
                  className="rounded-lg border border-border bg-surface-raised shadow-lg py-1 flex flex-col min-w-[200px]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTourOpen(true);
                      setHelpOpen(false);
                      setOpen(false);
                      onNavigate?.();
                    }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[36px] text-sm text-foreground hover:bg-surface transition-colors duration-150 cursor-pointer text-left"
                >
                  Take the product tour
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => closeAndNavigate('/terms')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[36px] text-sm text-foreground hover:bg-surface transition-colors duration-150 cursor-pointer text-left"
                >
                  Terms
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => closeAndNavigate('/privacy')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[36px] text-sm text-foreground hover:bg-surface transition-colors duration-150 cursor-pointer text-left"
                >
                  Privacy
                </button>
                {SUPPORT_EMAIL && (
                  <a
                    role="menuitem"
                    href={`mailto:${SUPPORT_EMAIL}`}
                    onClick={() => {
                      setHelpOpen(false);
                      setOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[36px] text-sm text-foreground hover:bg-surface transition-colors duration-150 cursor-pointer text-left"
                  >
                    <Mail className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
                    <span>Contact support</span>
                  </a>
                )}
                </div>
              </div>
            )}
          </div>

          {/* 5. Divider */}
          <div role="separator" className="my-1 border-t border-border-subtle" />

          {/* 6. Log out */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setHelpOpen(false);
              setOpen(false);
              onLogout?.();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-sm text-danger-text hover:bg-danger-subtle transition-colors duration-150 cursor-pointer text-left"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">Log out</span>
          </button>
        </div>
      )}
    </div>
  );
}
