import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  Trash2,
  Users,
  WifiOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, Button, IconButton } from '../ui';
import { makeChatKey, useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { useToastStore } from '../../store/toastStore';

const MAX_MESSAGE_CHARS = 2000;
const CHAR_COUNTER_THRESHOLD = 1800;

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function getCalendarDayKey(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function formatDayDividerLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';

  const now = new Date();
  const todayKey = getCalendarDayKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getCalendarDayKey(yesterday.toISOString());
  const targetKey = getCalendarDayKey(iso);

  if (targetKey === todayKey) return 'Today';
  if (targetKey === yesterdayKey) return 'Yesterday';

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  }).format(d);
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function MessageThread({
  activeChat,
  onBackMobile,
  onOpenRoomInfo,
}) {
  const authUser = useAuthStore((s) => s.user);
  const addToast = useToastStore((s) => s.addToast);

  const conversations = useChatStore((s) => s.conversations);
  const rooms = useChatStore((s) => s.rooms);
  const roomDetailsById = useChatStore((s) => s.roomDetailsById);
  const messagesByChat = useChatStore((s) => s.messagesByChat);
  const hasMoreByChat = useChatStore((s) => s.hasMoreByChat);
  const loadingMessagesByChat = useChatStore((s) => s.loadingMessagesByChat);
  const loadingOlderByChat = useChatStore((s) => s.loadingOlderByChat);
  const endedByDmUser = useChatStore((s) => s.endedByDmUser);
  const presenceByUser = useChatStore((s) => s.presenceByUser);
  const typingByChat = useChatStore((s) => s.typingByChat);
  const connectionState = useChatStore((s) => s.connectionState);

  const loadOlder = useChatStore((s) => s.loadOlder);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const retryMessage = useChatStore((s) => s.retryMessage);
  const deleteMessage = useChatStore((s) => s.deleteMessage);
  const sendTyping = useChatStore((s) => s.sendTyping);

  const scope = activeChat?.type;
  const targetId = activeChat?.id;
  const chatKey = scope && targetId ? makeChatKey(scope, targetId) : '';

  const messages = useMemo(
    () => (chatKey ? messagesByChat[chatKey] || [] : []),
    [chatKey, messagesByChat],
  );
  const hasMore = chatKey ? Boolean(hasMoreByChat[chatKey]) : false;
  const isInitialLoading = chatKey ? Boolean(loadingMessagesByChat[chatKey]) : false;
  const isLoadingOlder = chatKey ? Boolean(loadingOlderByChat[chatKey]) : false;
  const endedReason = scope === 'dm' && targetId ? endedByDmUser[targetId] : null;

  const activeConversation = useMemo(() => {
    if (scope !== 'dm') return null;
    return conversations.find((c) => c.otherUser?.id === targetId) || null;
  }, [scope, targetId, conversations]);

  const activeRoomDetail = useMemo(() => {
    if (scope !== 'room') return null;
    return (
      roomDetailsById[targetId] ||
      rooms.find((r) => r.id === targetId) ||
      null
    );
  }, [scope, targetId, roomDetailsById, rooms]);

  const isRoomOwner =
    scope === 'room' &&
    Boolean(activeRoomDetail?.owner) &&
    activeRoomDetail.owner === authUser?.id;

  const peerUser = activeConversation?.otherUser || null;
  const peerOnline =
    peerUser?.id !== undefined
      ? Boolean(presenceByUser[peerUser.id] ?? peerUser.online)
      : false;

  const [draft, setDraft] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [hasNewUnreadBelow, setHasNewUnreadBelow] = useState(false);

  const listRef = useRef(null);
  const textareaRef = useRef(null);
  const topSentinelRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const pendingScrollRestoreRef = useRef(null);
  const prevLastMsgIdRef = useRef(null);
  const prevChatKeyRef = useRef('');
  const lastTypingSentAtRef = useRef(0);
  const typingActiveRef = useRef(false);

  // Compute last own DM message ID that the other participant has read
  const lastSeenOwnMessageId = useMemo(() => {
    if (scope !== 'dm' || !activeConversation?.otherRead) return null;
    const { lastReadAt, lastReadMessageId } = activeConversation.otherRead;
    if (!lastReadAt && !lastReadMessageId) return null;

    const lastReadTime = lastReadAt ? new Date(lastReadAt).getTime() : null;
    let candidateId = null;

    for (const msg of messages) {
      if (msg.sender?.id !== authUser?.id || msg.status !== 'sent') continue;
      if (lastReadMessageId && msg.id === lastReadMessageId) {
        candidateId = msg.id;
        continue;
      }
      if (lastReadTime && msg.createdAt) {
        const msgTime = new Date(msg.createdAt).getTime();
        if (msgTime <= lastReadTime) {
          candidateId = msg.id;
        }
      }
    }
    return candidateId;
  }, [scope, activeConversation, messages, authUser?.id]);

  // Active typing users (expired entries are pruned by chatStore timer)
  const typingUsers = useMemo(() => {
    if (!chatKey) return [];
    const map = typingByChat[chatKey] || {};
    return Object.values(map).filter((u) => u.userId !== authUser?.id);
  }, [chatKey, typingByChat, authUser?.id]);

  const typingText = useMemo(() => {
    if (typingUsers.length === 0) return '';
    if (typingUsers.length === 1) return `${typingUsers[0].userName} is typing...`;
    if (typingUsers.length === 2) {
      return `${typingUsers[0].userName} and ${typingUsers[1].userName} are typing...`;
    }
    return `${typingUsers.length} people are typing...`;
  }, [typingUsers]);

  const scrollToBottom = useCallback((instant = false) => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: instant || prefersReducedMotion() ? 'auto' : 'smooth',
    });
    isNearBottomRef.current = true;
    setHasNewUnreadBelow(false);
  }, []);

  const handleLoadOlder = useCallback(async () => {
    if (!scope || !targetId || !hasMore || isLoadingOlder) return;
    const el = listRef.current;
    if (el) {
      pendingScrollRestoreRef.current = {
        prevScrollHeight: el.scrollHeight,
        prevScrollTop: el.scrollTop,
      };
    }
    await loadOlder(scope, targetId);
  }, [scope, targetId, hasMore, isLoadingOlder, loadOlder]);

  // Preserve scroll position when prepending older messages, or auto-scroll when near bottom
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;

    if (pendingScrollRestoreRef.current) {
      const { prevScrollHeight, prevScrollTop } = pendingScrollRestoreRef.current;
      pendingScrollRestoreRef.current = null;
      const heightDiff = el.scrollHeight - prevScrollHeight;
      el.scrollTop = prevScrollTop + Math.max(0, heightDiff);
      return;
    }

    const lastMsg = messages[messages.length - 1];
    const lastId = lastMsg?.id || lastMsg?.clientId || null;
    const switchedChat = prevChatKeyRef.current !== chatKey;
    const newTailArrived = lastId && lastId !== prevLastMsgIdRef.current;

    prevChatKeyRef.current = chatKey;
    prevLastMsgIdRef.current = lastId;

    if (switchedChat) {
      isNearBottomRef.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }

    if (newTailArrived) {
      const isOwnNew = lastMsg?.sender?.id === authUser?.id;
      if (isOwnNew || isNearBottomRef.current) {
        el.scrollTo({
          top: el.scrollHeight,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      }
    }
  }, [messages, chatKey, authUser?.id]);

  // Track scroll position + show "New messages" pill when user scrolls up and new messages arrive
  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= 120;
    isNearBottomRef.current = nearBottom;
    if (nearBottom && hasNewUnreadBelow) {
      setHasNewUnreadBelow(false);
    }
  };

  useEffect(() => {
    const lastMsg = messages[messages.length - 1];
    if (!lastMsg) return;
    if (lastMsg.sender?.id !== authUser?.id && !isNearBottomRef.current) {
      // Only show jump pill when user scrolled up; safe asynchronous microtask avoids sync effect lint warning
      const timer = setTimeout(() => {
        if (!isNearBottomRef.current) {
          setHasNewUnreadBelow(true);
        }
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [messages, authUser?.id]);

  // IntersectionObserver for top infinite scroll
  useEffect(() => {
    const root = listRef.current;
    const sentinel = topSentinelRef.current;
    if (!root || !sentinel || !hasMore || isInitialLoading) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore && !isLoadingOlder) {
          handleLoadOlder();
        }
      },
      { root, threshold: 0.1 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isLoadingOlder, isInitialLoading, handleLoadOlder]);

  // Auto-resize composer textarea up to 6 lines
  const syncTextareaHeight = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    const maxHeight = 144; // ~6 lines
    ta.style.height = `${Math.min(ta.scrollHeight, maxHeight)}px`;
  };

  const stopTypingSignal = useCallback(() => {
    if (typingActiveRef.current && scope && targetId) {
      typingActiveRef.current = false;
      sendTyping(scope, targetId, false);
    }
  }, [scope, targetId, sendTyping]);

  useEffect(() => {
    return () => {
      if (typingActiveRef.current && scope && targetId) {
        sendTyping(scope, targetId, false);
        typingActiveRef.current = false;
      }
    };
  }, [scope, targetId, sendTyping]);

  const handleDraftChange = (e) => {
    const val = e.target.value;
    setDraft(val);
    syncTextareaHeight();

    if (!scope || !targetId || endedReason || connectionState === 'offline') {
      return;
    }

    if (!val.trim()) {
      stopTypingSignal();
      return;
    }

    const now = Date.now();
    if (!typingActiveRef.current || now - lastTypingSentAtRef.current >= 2000) {
      typingActiveRef.current = true;
      lastTypingSentAtRef.current = now;
      sendTyping(scope, targetId, true);
    }
  };

  const handleSubmit = async () => {
    if (!scope || !targetId || endedReason || connectionState === 'offline') {
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (draft.length > MAX_MESSAGE_CHARS) {
      addToast({
        variant: 'warning',
        title: 'Message is too long',
        description: `Messages cannot exceed ${MAX_MESSAGE_CHARS} characters.`,
      });
      return;
    }

    const textToSend = draft;
    setDraft('');
    stopTypingSignal();
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    });

    await sendMessage({ scope, targetId, text: textToSend });
  };

  const handleComposerKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleDelete = async (messageId) => {
    setDeletingId(messageId);
    try {
      await deleteMessage(messageId);
    } catch (err) {
      addToast({
        variant: 'danger',
        title: 'Could not delete message',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  // Group messages with calendar date dividers
  const itemsWithDividers = useMemo(() => {
    const result = [];
    let prevDayKey = '';

    for (const msg of messages) {
      const dayKey = getCalendarDayKey(msg.createdAt);
      if (dayKey && dayKey !== prevDayKey) {
        result.push({
          kind: 'divider',
          key: `div-${dayKey}`,
          label: formatDayDividerLabel(msg.createdAt),
        });
        prevDayKey = dayKey;
      }
      result.push({
        kind: 'message',
        key: msg.id || msg.clientId,
        msg,
      });
    }
    return result;
  }, [messages]);

  const composerDisabled = Boolean(endedReason) || connectionState === 'offline';
  const charCount = draft.length;
  const overLimit = charCount > MAX_MESSAGE_CHARS;

  return (
    <div className="flex flex-col h-full min-h-0 bg-background">
      {/* Thread Header */}
      <header className="h-16 px-4 border-b border-border-subtle bg-surface flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <IconButton
            aria-label="Back to conversations"
            className="lg:hidden min-h-[44px] min-w-[44px]"
            onClick={onBackMobile}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </IconButton>

          {scope === 'dm' ? (
            <Link
              to={`/u/${targetId}`}
              className="flex items-center gap-3 min-w-0 group"
            >
              <div className="relative shrink-0">
                <Avatar
                  src={peerUser?.avatar?.url || ''}
                  name={peerUser?.name || 'Member'}
                  size="sm"
                />
                {!endedReason && peerOnline && (
                  <span
                    aria-label="Online"
                    className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-surface"
                  />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-semibold text-foreground truncate group-hover:text-accent-text transition-colors">
                  {peerUser?.name || 'Direct message'}
                </h2>
                {!endedReason && (
                  <p className="text-xs text-muted truncate">
                    {peerOnline ? 'Online' : 'Offline'}
                  </p>
                )}
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-accent-subtle text-accent-text flex items-center justify-center shrink-0">
                {activeRoomDetail?.visibility === 'private' ? (
                  <Lock className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Users className="h-4 w-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-semibold text-foreground truncate">
                    {activeRoomDetail?.name || 'Study room'}
                  </h2>
                  {activeRoomDetail?.memberCount !== undefined && (
                    <Badge variant="neutral" className="hidden sm:inline-flex">
                      {activeRoomDetail.memberCount}/{activeRoomDetail.maxMembers}
                    </Badge>
                  )}
                </div>
                {activeRoomDetail?.topic && (
                  <p className="text-xs text-muted truncate">
                    {activeRoomDetail.topic}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {scope === 'dm' && peerUser?.id && (
            <Link to={`/u/${peerUser.id}`}>
              <Button type="button" variant="secondary" size="sm">
                View profile
              </Button>
            </Link>
          )}
          {scope === 'room' && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onOpenRoomInfo}
              className="min-h-[40px]"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Room info</span>
            </Button>
          )}
        </div>
      </header>

      {/* Connection Status Banner */}
      {connectionState !== 'connected' && (
        <div
          role="status"
          className={`px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 border-b ${
            connectionState === 'reconnecting'
              ? 'bg-warning-subtle text-warning-foreground border-warning/30'
              : 'bg-danger-subtle text-danger-text border-danger/30'
          }`}
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {connectionState === 'reconnecting'
              ? 'Reconnecting to live chat...'
              : 'Offline. Attempting to restore connection.'}
          </span>
        </div>
      )}

      {/* Message List */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={listRef}
          onScroll={handleScroll}
          role="log"
          aria-live="polite"
          aria-label="Message history"
          className="h-full overflow-y-auto px-4 sm:px-6 py-4 flex flex-col gap-3"
        >
          <div ref={topSentinelRef} className="h-1 shrink-0" />

          {hasMore && (
            <div className="flex justify-center py-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={isLoadingOlder}
                onClick={handleLoadOlder}
              >
                Load older messages
              </Button>
            </div>
          )}

          {isInitialLoading && messages.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-muted text-sm gap-2">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Loading messages...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4">
              <p className="font-display text-sm font-semibold text-foreground">
                No messages yet
              </p>
              <p className="text-xs text-muted mt-1 max-w-xs">
                {scope === 'dm'
                  ? `Start the conversation with ${peerUser?.name || 'your connection'}.`
                  : 'Say hello to kick off the study room conversation.'}
              </p>
            </div>
          ) : (
            itemsWithDividers.map((item) => {
              if (item.kind === 'divider') {
                return (
                  <div
                    key={item.key}
                    className="flex items-center gap-3 my-2"
                    aria-hidden="true"
                  >
                    <div className="flex-1 h-px bg-border-subtle" />
                    <span className="text-xs font-medium text-muted px-2">
                      {item.label}
                    </span>
                    <div className="flex-1 h-px bg-border-subtle" />
                  </div>
                );
              }

              const msg = item.msg;
              const isOwn = msg.sender?.id === authUser?.id;
              const canDelete =
                !msg.deleted &&
                msg.status === 'sent' &&
                (isOwn || isRoomOwner);
              const isSeen = isOwn && lastSeenOwnMessageId === msg.id;

              return (
                <div
                  key={item.key}
                  className={`group flex flex-col ${
                    isOwn ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`flex items-end gap-2 max-w-[85%] sm:max-w-[72%] ${
                      isOwn ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    {!isOwn && scope === 'room' && (
                      <Avatar
                        src={msg.sender?.avatar?.url || ''}
                        name={msg.sender?.name || 'Member'}
                        size="xs"
                        className="mb-0.5"
                      />
                    )}

                    <div className="flex flex-col gap-1 min-w-0">
                      {!isOwn && scope === 'room' && (
                        <span className="text-xs font-medium text-muted px-1">
                          {msg.sender?.name || 'Member'}
                        </span>
                      )}

                      <div className="flex items-center gap-1.5">
                        {isOwn && canDelete && (
                          <button
                            type="button"
                            aria-label="Delete message"
                            disabled={deletingId === msg.id}
                            onClick={() => handleDelete(msg.id)}
                            className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-muted hover:text-danger-text hover:bg-danger-subtle transition-all cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}

                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                            msg.deleted
                              ? 'bg-surface border border-border-subtle text-muted italic'
                              : isOwn
                                ? 'bg-accent text-accent-foreground rounded-br-sm'
                                : 'bg-surface-raised border border-border text-foreground rounded-bl-sm'
                          }`}
                        >
                          {msg.deleted ? (
                            <p>Message deleted</p>
                          ) : (
                            <p className="whitespace-pre-wrap break-words">
                              {msg.text}
                            </p>
                          )}
                        </div>

                        {!isOwn && canDelete && (
                          <button
                            type="button"
                            aria-label="Delete message"
                            disabled={deletingId === msg.id}
                            onClick={() => handleDelete(msg.id)}
                            className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-muted hover:text-danger-text hover:bg-danger-subtle transition-all cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Metadata row: timestamp, sending/failed, seen */}
                  <div
                    className={`flex items-center gap-2 mt-1 px-1 text-[11px] text-muted ${
                      !isOwn && scope === 'room' ? 'pl-9' : ''
                    }`}
                  >
                    <span className="tabular-nums">
                      {formatTime(msg.createdAt)}
                    </span>

                    {msg.status === 'sending' && (
                      <span>Sending...</span>
                    )}

                    {msg.status === 'failed' && (
                      <span className="inline-flex items-center gap-1.5 text-danger-text">
                        <AlertCircle className="h-3 w-3" aria-hidden="true" />
                        <span>Failed</span>
                        <button
                          type="button"
                          onClick={() =>
                            retryMessage(scope, targetId, msg.clientId)
                          }
                          className="inline-flex items-center gap-1 font-medium underline hover:no-underline cursor-pointer"
                        >
                          <RefreshCw className="h-3 w-3" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      </span>
                    )}

                    {isSeen && (
                      <span className="inline-flex items-center gap-0.5 text-accent-text font-medium">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>Seen</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Jump to bottom button when scrolled up on new incoming messages */}
        {hasNewUnreadBelow && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => scrollToBottom(false)}
              className="shadow-md rounded-full"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New messages</span>
            </Button>
          </div>
        )}
      </div>

      {/* Typing Indicator */}
      <div className="px-4 sm:px-6 min-h-[22px] flex items-center text-xs text-muted bg-background shrink-0">
        {typingText && <span>{typingText}</span>}
      </div>

      {/* Ended DM notice or Composer */}
      <div className="px-4 sm:px-6 pb-4 pt-1 bg-background border-t border-border-subtle shrink-0">
        {endedReason ? (
          <div
            role="status"
            className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-muted flex items-center gap-2.5 my-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-warning-foreground" aria-hidden="true" />
            <span>{endedReason}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 pt-2">
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                rows={1}
                value={draft}
                onChange={handleDraftChange}
                onKeyDown={handleComposerKeyDown}
                onBlur={stopTypingSignal}
                disabled={composerDisabled}
                aria-label="Write a message"
                placeholder={
                  connectionState === 'offline'
                    ? 'Reconnecting...'
                    : 'Write a message... (Enter to send, Shift+Enter for new line)'
                }
                className="flex-1 min-h-[44px] max-h-[144px] resize-none rounded-lg bg-surface-raised border border-border px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted focus:outline-none focus:border-accent disabled:opacity-50 disabled:cursor-not-allowed"
              />
              <Button
                type="button"
                variant="primary"
                disabled={
                  composerDisabled || !draft.trim() || overLimit
                }
                onClick={handleSubmit}
                aria-label="Send message"
                className="min-h-[44px] min-w-[44px] shrink-0"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
            {charCount >= CHAR_COUNTER_THRESHOLD && (
              <div className="flex justify-end">
                <span
                  className={`text-xs font-mono tabular-nums ${
                    overLimit ? 'text-danger-text font-medium' : 'text-muted'
                  }`}
                >
                  {charCount} / {MAX_MESSAGE_CHARS}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
