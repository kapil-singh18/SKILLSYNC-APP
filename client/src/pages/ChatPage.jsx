import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  KeyRound,
  Lock,
  MessageSquare,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageThread } from '../components/chat/MessageThread';
import { RoomInfoDrawer } from '../components/chat/RoomInfoDrawer';
import {
  BrowseRoomsModal,
  CreateRoomModal,
  JoinByCodeModal,
} from '../components/chat/RoomModals';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  Input,
  SkeletonText,
} from '../components/ui';
import { useChatStore } from '../store/chatStore';
import { useToastStore } from '../store/toastStore';

function formatRelativeShort(iso) {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d`;
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export default function ChatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const addToast = useToastStore((s) => s.addToast);

  const conversations = useChatStore((s) => s.conversations);
  const conversationsStatus = useChatStore((s) => s.conversationsStatus);
  const rooms = useChatStore((s) => s.rooms);
  const roomsStatus = useChatStore((s) => s.roomsStatus);
  const activeChat = useChatStore((s) => s.activeChat);
  const presenceByUser = useChatStore((s) => s.presenceByUser);
  const unreadSummary = useChatStore((s) => s.unreadSummary);

  const loadConversations = useChatStore((s) => s.loadConversations);
  const loadRooms = useChatStore((s) => s.loadRooms);
  const openDm = useChatStore((s) => s.openDm);
  const openRoom = useChatStore((s) => s.openRoom);
  const closeActiveChat = useChatStore((s) => s.closeActiveChat);

  const queryUser = searchParams.get('user');
  const queryRoom = searchParams.get('room');

  const [tab, setTab] = useState(queryRoom ? 'rooms' : 'direct');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [joinCodeOpen, setJoinCodeOpen] = useState(false);
  const [roomDrawerOpen, setRoomDrawerOpen] = useState(false);

  const handledDeepLinkRef = useRef('');

  useEffect(() => {
    loadConversations().catch(() => {});
    loadRooms().catch(() => {});
  }, [loadConversations, loadRooms]);

  const selectDm = useCallback(
    async (userId) => {
      setRoomDrawerOpen(false);
      setSearchParams({ user: userId }, { replace: true });
      try {
        await openDm(userId);
      } catch (err) {
        addToast({
          variant: 'danger',
          title: 'Could not open conversation',
          description: err?.message || 'Unable to message this user.',
        });
      }
    },
    [openDm, setSearchParams, addToast],
  );

  const selectRoom = useCallback(
    async (roomId) => {
      setRoomDrawerOpen(false);
      setSearchParams({ room: roomId }, { replace: true });
      try {
        await openRoom(roomId);
      } catch (err) {
        addToast({
          variant: 'danger',
          title: 'Could not open room',
          description: err?.message || 'You may no longer have access.',
        });
      }
    },
    [openRoom, setSearchParams, addToast],
  );

  // Sync URL ?user= or ?room= query parameters cleanly
  useEffect(() => {
    const key = queryUser
      ? `dm:${queryUser}`
      : queryRoom
        ? `room:${queryRoom}`
        : '';
    if (!key || handledDeepLinkRef.current === key) return;
    handledDeepLinkRef.current = key;

    if (queryUser) {
      openDm(queryUser).catch((err) => {
        addToast({
          variant: 'danger',
          title: 'Cannot start conversation',
          description: err?.message || 'You can only message accepted connections.',
        });
      });
    } else if (queryRoom) {
      openRoom(queryRoom).catch((err) => {
        addToast({
          variant: 'danger',
          title: 'Cannot open study room',
          description: err?.message || 'Study room is unavailable.',
        });
      });
    }
  }, [queryUser, queryRoom, openDm, openRoom, addToast]);

  const handleMobileBack = () => {
    setRoomDrawerOpen(false);
    handledDeepLinkRef.current = '';
    setSearchParams({}, { replace: true });
    closeActiveChat();
  };

  const normalizedSearch = search.trim().toLowerCase();

  const filteredConversations = useMemo(() => {
    if (!normalizedSearch) return conversations;
    return conversations.filter((c) =>
      (c.otherUser?.name || '').toLowerCase().includes(normalizedSearch),
    );
  }, [conversations, normalizedSearch]);

  const filteredRooms = useMemo(() => {
    if (!normalizedSearch) return rooms;
    return rooms.filter(
      (r) =>
        (r.name || '').toLowerCase().includes(normalizedSearch) ||
        (r.topic || '').toLowerCase().includes(normalizedSearch) ||
        (r.tags || []).some((t) => t.toLowerCase().includes(normalizedSearch)),
    );
  }, [rooms, normalizedSearch]);

  const hasActiveThread = Boolean(activeChat);

  return (
    <div className="h-[calc(100dvh-4rem)] flex overflow-hidden bg-background">
      {/* Left panel: Conversations & Rooms list */}
      <aside
        aria-label="Conversations and study rooms"
        className={`w-full lg:w-80 xl:w-96 shrink-0 border-r border-border-subtle bg-surface flex-col min-h-0 ${
          hasActiveThread ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Tabs + Search */}
        <div className="p-4 border-b border-border-subtle flex flex-col gap-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-lg font-semibold text-foreground">
              Chat
            </h1>
            {tab === 'rooms' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create room</span>
              </Button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Chat categories"
            className="grid grid-cols-2 gap-1 p-1 rounded-md bg-background border border-border"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'direct'}
              onClick={() => setTab('direct')}
              className={`min-h-[38px] px-3 py-1.5 rounded-sm text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                tab === 'direct'
                  ? 'bg-surface-raised text-foreground shadow-sm'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              <span>Direct</span>
              {unreadSummary.dm > 0 && (
                <Badge variant="accent" className="font-mono tabular-nums">
                  {unreadSummary.dm}
                </Badge>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'rooms'}
              onClick={() => setTab('rooms')}
              className={`min-h-[38px] px-3 py-1.5 rounded-sm text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                tab === 'rooms'
                  ? 'bg-surface-raised text-foreground shadow-sm'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              <span>Rooms</span>
              {unreadSummary.rooms > 0 && (
                <Badge variant="accent" className="font-mono tabular-nums">
                  {unreadSummary.rooms}
                </Badge>
              )}
            </button>
          </div>

          <Input
            aria-label={tab === 'direct' ? 'Filter direct messages' : 'Filter rooms'}
            placeholder={tab === 'direct' ? 'Search connections...' : 'Search my rooms...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />

          {tab === 'rooms' && (
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setBrowseOpen(true)}
                className="min-h-[40px]"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                <span>Browse</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setJoinCodeOpen(true)}
                className="min-h-[40px]"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Join code</span>
              </Button>
            </div>
          )}
        </div>

        {/* List body */}
        <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
          {tab === 'direct' ? (
            conversationsStatus === 'loading' && conversations.length === 0 ? (
              <div className="p-4 flex flex-col gap-4">
                <SkeletonText lines={2} />
                <SkeletonText lines={2} />
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-4 my-auto">
                <EmptyState
                  icon={<MessageSquare className="h-6 w-6" />}
                  title={
                    normalizedSearch
                      ? 'No matching conversations'
                      : 'No direct messages yet'
                  }
                  description={
                    normalizedSearch
                      ? 'Try a different name.'
                      : 'Connect with peers or mentors on Network, then click Message to start chatting.'
                  }
                  action={
                    !normalizedSearch ? (
                      <Link to="/network?tab=connections">
                        <Button variant="secondary" size="sm">
                          Go to Network
                        </Button>
                      </Link>
                    ) : null
                  }
                />
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const peer = conv.otherUser;
                if (!peer) return null;
                const isSelected =
                  activeChat?.type === 'dm' && activeChat.id === peer.id;
                const online = Boolean(presenceByUser[peer.id] ?? peer.online);
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => selectDm(peer.id)}
                    className={`w-full min-h-[64px] rounded-lg px-3 py-2.5 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-accent-subtle text-foreground'
                        : 'hover:bg-surface-raised text-foreground'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <Avatar
                        src={peer.avatar?.url || ''}
                        name={peer.name}
                        size="md"
                      />
                      {online && (
                        <span
                          aria-label="Online"
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-surface"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold truncate">
                          {peer.name}
                        </span>
                        <span className="text-[11px] text-muted tabular-nums shrink-0">
                          {formatRelativeShort(
                            conv.lastMessage?.createdAt || conv.lastMessageAt,
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs text-muted truncate">
                          {conv.lastMessage?.text || 'Start the conversation'}
                        </p>
                        {conv.unreadCount > 0 && (
                          <Badge
                            variant="accent"
                            className="font-mono tabular-nums"
                          >
                            {conv.unreadCount}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )
          ) : roomsStatus === 'loading' && rooms.length === 0 ? (
            <div className="p-4 flex flex-col gap-4">
              <SkeletonText lines={2} />
              <SkeletonText lines={2} />
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="p-4 my-auto">
              <EmptyState
                icon={<Users className="h-6 w-6" />}
                title={
                  normalizedSearch ? 'No matching rooms' : 'No study rooms yet'
                }
                description={
                  normalizedSearch
                    ? 'Try clearing your search.'
                    : 'Browse public study rooms, join with an invite code, or create your own.'
                }
              />
            </div>
          ) : (
            filteredRooms.map((room) => {
              const isSelected =
                activeChat?.type === 'room' && activeChat.id === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => selectRoom(room.id)}
                  className={`w-full min-h-[64px] rounded-lg px-3 py-2.5 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-accent-subtle text-foreground'
                      : 'hover:bg-surface-raised text-foreground'
                  }`}
                >
                  <div className="h-10 w-10 rounded-lg bg-surface-raised border border-border flex items-center justify-center shrink-0 text-accent-text">
                    {room.visibility === 'private' ? (
                      <Lock className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Users className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold truncate">
                        {room.name}
                      </span>
                      <span className="text-[11px] text-muted tabular-nums shrink-0">
                        {formatRelativeShort(room.lastMessageAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-muted truncate">
                        {room.memberCount}/{room.maxMembers} members
                        {room.topic ? ` · ${room.topic}` : ''}
                      </p>
                      {room.unreadCount > 0 && (
                        <Badge
                          variant="accent"
                          className="font-mono tabular-nums"
                        >
                          {room.unreadCount}
                        </Badge>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right panel: Active thread or empty placeholder */}
      <section
        aria-label="Active conversation"
        className={`flex-1 min-w-0 min-h-0 flex-col ${
          hasActiveThread ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {activeChat ? (
          <MessageThread
            activeChat={activeChat}
            onBackMobile={handleMobileBack}
            onOpenRoomInfo={() => setRoomDrawerOpen(true)}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <EmptyState
              icon={<MessageSquare className="h-7 w-7" />}
              title="Select a conversation or study room"
              description="Message your accepted connections directly, or join a study room to collaborate in real time."
              action={
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setTab('rooms');
                      setBrowseOpen(true);
                    }}
                  >
                    Browse study rooms
                  </Button>
                  <Link to="/network?tab=connections">
                    <Button type="button" variant="primary">
                      View connections
                    </Button>
                  </Link>
                </div>
              }
            />
          </div>
        )}
      </section>

      {/* Modals & Room Info Drawer */}
      <CreateRoomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(room) => {
          setTab('rooms');
          selectRoom(room.id);
        }}
      />

      <BrowseRoomsModal
        open={browseOpen}
        onClose={() => setBrowseOpen(false)}
        onOpenRoom={(roomId) => {
          setTab('rooms');
          selectRoom(roomId);
        }}
      />

      <JoinByCodeModal
        open={joinCodeOpen}
        onClose={() => setJoinCodeOpen(false)}
        onOpenRoom={(roomId) => {
          setTab('rooms');
          selectRoom(roomId);
        }}
      />

      {activeChat?.type === 'room' && (
        <RoomInfoDrawer
          open={roomDrawerOpen}
          onClose={() => setRoomDrawerOpen(false)}
          roomId={activeChat.id}
        />
      )}
    </div>
  );
}
