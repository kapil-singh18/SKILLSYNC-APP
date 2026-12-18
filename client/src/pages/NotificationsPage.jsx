import { useEffect, useRef } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Settings,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatRelativeTime } from '../utils/formatRelativeTime';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  IconButton,
  PageHeader,
  Skeleton,
  Tabs,
} from '../components/ui';
import { useNotificationStore } from '../store/notificationStore';
import { useToastStore } from '../store/toastStore';

const CATEGORY_LABELS = {
  connections: 'Connections',
  learning: 'Learning',
  applications: 'Applications',
  sessions: 'Sessions',
  system: 'System',
};

export default function NotificationsPage() {
  const navigate = useNavigate();
  const sentinelRef = useRef(null);

  const items = useNotificationStore((s) => s.items);
  const listStatus = useNotificationStore((s) => s.listStatus);
  const loadingMore = useNotificationStore((s) => s.loadingMore);
  const filterUnread = useNotificationStore((s) => s.filterUnread);
  const hasMore = useNotificationStore((s) => s.hasMore);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const error = useNotificationStore((s) => s.error);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);
  const loadMoreNotifications = useNotificationStore(
    (s) => s.loadMoreNotifications,
  );
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const deleteOne = useNotificationStore((s) => s.deleteOne);
  const clearRead = useNotificationStore((s) => s.clearRead);
  const addToast = useToastStore((s) => s.addToast);

  useEffect(() => {
    fetchNotifications({ unread: false }).catch(() => {});
  }, [fetchNotifications]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreNotifications().catch(() => {});
        }
      },
      { rootMargin: '160px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMoreNotifications, items.length]);

  const activeTab = filterUnread ? 'unread' : 'all';
  const hasReadItems = items.some((item) => Boolean(item.readAt));

  const handleTabChange = (nextTab) => {
    fetchNotifications({ unread: nextTab === 'unread' }).catch(() => {});
  };

  const handleOpenNotification = async (item) => {
    if (!item.readAt) {
      markRead(item.id).catch(() => {});
    }
    if (item.link?.startsWith('/')) {
      navigate(item.link);
    }
  };

  const handleMarkOneRead = async (event, id) => {
    event.stopPropagation();
    try {
      await markRead(id);
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not mark notification read',
        description: err?.message || 'Please try again.',
      });
    }
  };

  const handleDeleteOne = async (event, id) => {
    event.stopPropagation();
    try {
      await deleteOne(id);
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not delete notification',
        description: err?.message || 'Please try again.',
      });
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllRead();
      addToast({
        variant: 'success',
        title: 'All notifications marked as read',
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Unable to mark all read',
        description: err?.message || 'Please try again.',
      });
    }
  };

  const handleClearRead = async () => {
    try {
      const res = await clearRead();
      addToast({
        variant: 'info',
        title:
          res?.deletedCount > 0
            ? `Cleared ${res.deletedCount} read ${res.deletedCount === 1 ? 'notification' : 'notifications'}`
            : 'No read notifications to clear',
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Unable to clear read notifications',
        description: err?.message || 'Please try again.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-6">
      <PageHeader
        eyebrow="Activity"
        title="Notifications"
        description="Stay updated on connection requests, verified skills, completed roadmaps, and account updates."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/profile?tab=notifications">
              <Button type="button" variant="secondary" size="sm">
                <Settings className="h-4 w-4" aria-hidden="true" />
                <span>Preferences</span>
              </Button>
            </Link>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleMarkAllRead}
              >
                <CheckCheck className="h-4 w-4" aria-hidden="true" />
                <span>Mark all as read</span>
              </Button>
            )}
            {!filterUnread && hasReadItems && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearRead}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Clear read</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          items={[
            { value: 'all', label: 'All' },
            {
              value: 'unread',
              label: unreadCount > 0 ? `Unread (${unreadCount})` : 'Unread',
            },
          ]}
        />
      </div>

      {listStatus === 'loading' && items.length === 0 ? (
        <Card>
          <CardContent className="py-5 flex flex-col gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="flex items-start gap-3">
                <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                <div className="flex-1 flex flex-col gap-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3.5 w-full" />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : listStatus === 'error' && items.length === 0 ? (
        <ErrorState
          title="Unable to load notifications"
          description={error || 'Please try again.'}
          onRetry={() => fetchNotifications({ unread: filterUnread }).catch(() => {})}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title={
            filterUnread ? 'No unread notifications' : 'No notifications yet'
          }
          description={
            filterUnread
              ? 'Everything has been read.'
              : 'When someone sends you a connection request or you verify a skill, it will appear here.'
          }
          action={
            filterUnread ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleTabChange('all')}
              >
                View all notifications
              </Button>
            ) : null
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-border-subtle">
            {items.map((item) => {
              const isUnread = !item.readAt;
              return (
                <div
                  key={item.id}
                  className={`px-4 sm:px-6 py-4 flex items-start gap-3.5 transition-colors ${
                    isUnread ? 'bg-accent-subtle/35' : 'bg-surface'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenNotification(item)}
                    className="flex-1 min-w-0 flex items-start gap-3.5 text-left cursor-pointer"
                  >
                    <div className="shrink-0 pt-0.5">
                      {item.actor ? (
                        <Avatar
                          src={item.actor.avatar?.url || ''}
                          name={item.actor.name}
                          size="md"
                        />
                      ) : (
                        <span className="h-10 w-10 rounded-full bg-surface-raised border border-border flex items-center justify-center text-accent-text">
                          {item.category === 'system' ? (
                            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                          ) : (
                            <Bell className="h-5 w-5" aria-hidden="true" />
                          )}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {item.title}
                        </span>
                        <Badge variant="neutral">
                          {CATEGORY_LABELS[item.category] || item.category}
                        </Badge>
                        {isUnread && (
                          <span
                            aria-label="Unread"
                            className="h-2 w-2 rounded-full bg-accent shrink-0"
                          />
                        )}
                      </div>
                      <p className="text-sm text-muted mt-1 leading-relaxed break-words">
                        {item.body}
                      </p>
                      <p className="text-xs text-muted mt-1.5">
                        {formatRelativeTime(item.createdAt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {isUnread && (
                      <IconButton
                        size="sm"
                        aria-label="Mark as read"
                        onClick={(e) => handleMarkOneRead(e, item.id)}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                    )}
                    <IconButton
                      size="sm"
                      aria-label="Delete notification"
                      onClick={(e) => handleDeleteOne(e, item.id)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </IconButton>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {hasMore && (
        <div
          ref={sentinelRef}
          className="flex items-center justify-center py-2"
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={loadingMore}
            onClick={() => loadMoreNotifications().catch(() => {})}
          >
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}
