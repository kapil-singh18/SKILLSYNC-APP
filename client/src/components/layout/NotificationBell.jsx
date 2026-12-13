import { useEffect, useId, useRef, useState } from 'react';
import { Bell, CheckCheck, Settings, ShieldAlert } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useNotificationStore } from '../../store/notificationStore';
import { useToastStore } from '../../store/toastStore';
import { formatRelativeTime } from '../../utils/formatRelativeTime';
import { Avatar, Button, IconButton } from '../ui';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();
  const navigate = useNavigate();

  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const recentItems = useNotificationStore((s) => s.recentItems);
  const recentStatus = useNotificationStore((s) => s.recentStatus);
  const fetchRecentNotifications = useNotificationStore(
    (s) => s.fetchRecentNotifications,
  );
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const addToast = useToastStore((s) => s.addToast);

  useEffect(() => {
    if (!open) return undefined;
    fetchRecentNotifications().catch(() => {});

    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, fetchRecentNotifications]);

  const badgeText = unreadCount > 9 ? '9+' : String(unreadCount);

  const handleItemClick = async (item) => {
    setOpen(false);
    if (!item.readAt) {
      markRead(item.id).catch(() => {});
    }
    if (item.link?.startsWith('/')) {
      navigate(item.link);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllRead();
    } catch {
      addToast({
        variant: 'error',
        title: 'Unable to mark notifications read',
        description: 'Please try again.',
      });
    }
  };

  return (
    <div ref={containerRef} className="relative inline-flex">
      <div className="relative inline-flex">
        <IconButton
          ref={triggerRef}
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : 'Notifications'
          }
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => setOpen((prev) => !prev)}
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
        </IconButton>

        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-accent-foreground text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center border border-background"
          >
            {badgeText}
          </span>
        )}
      </div>

      <span className="sr-only" aria-live="polite">
        {unreadCount > 0 ? `${unreadCount} unread notifications` : 'No unread notifications'}
      </span>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Recent notifications"
          className="fixed sm:absolute top-16 sm:top-full right-4 sm:right-0 sm:mt-2 w-[calc(100vw-2rem)] sm:w-96 max-w-md rounded-xl bg-surface-raised border border-border shadow-lg z-40 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-accent-text">
                  ({unreadCount} unread)
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {unreadCount > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleMarkAllRead}
                  className="text-xs px-2 min-h-[32px]"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mark all read</span>
                </Button>
              )}
              <Link
                to="/profile?tab=notifications"
                onClick={() => setOpen(false)}
                aria-label="Notification preferences"
                className="inline-flex items-center justify-center h-8 w-8 rounded-md text-muted hover:text-foreground hover:bg-surface transition-colors"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border-subtle">
            {recentStatus === 'loading' && recentItems.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-muted">
                Loading notifications...
              </div>
            ) : recentItems.length === 0 ? (
              <div className="px-4 py-10 text-center flex flex-col items-center gap-2">
                <Bell className="h-6 w-6 text-muted" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">
                  You&apos;re all caught up
                </p>
                <p className="text-xs text-muted">
                  Updates on connections, assessments, and roadmaps appear here.
                </p>
              </div>
            ) : (
              recentItems.map((item) => {
                const isUnread = !item.readAt;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      isUnread
                        ? 'bg-accent-subtle/40 hover:bg-accent-subtle/60'
                        : 'hover:bg-surface'
                    }`}
                  >
                    <div className="shrink-0 pt-0.5">
                      {item.actor ? (
                        <Avatar
                          src={item.actor.avatar?.url || ''}
                          name={item.actor.name}
                          size="sm"
                        />
                      ) : (
                        <span className="h-8 w-8 rounded-full bg-surface border border-border flex items-center justify-center text-accent-text">
                          {item.category === 'system' ? (
                            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Bell className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-foreground truncate">
                          {item.title}
                        </p>
                        <span className="text-[11px] text-muted whitespace-nowrap shrink-0">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-muted line-clamp-2 mt-0.5 leading-relaxed">
                        {item.body}
                      </p>
                    </div>

                    {isUnread && (
                      <span
                        aria-label="Unread"
                        className="h-2 w-2 rounded-full bg-accent shrink-0 mt-2"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-border-subtle bg-surface flex items-center justify-between">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-accent-text hover:underline py-1"
            >
              View all
            </Link>
            <Link
              to="/profile?tab=notifications"
              onClick={() => setOpen(false)}
              className="text-xs text-muted hover:text-foreground py-1"
            >
              Settings
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
