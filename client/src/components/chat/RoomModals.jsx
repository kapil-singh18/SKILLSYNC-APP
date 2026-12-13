import { useCallback, useEffect, useState } from 'react';
import { Lock, Search, Users } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Select,
  SkeletonText,
  Textarea,
} from '../ui';
import { useChatStore } from '../../store/chatStore';
import { useToastStore } from '../../store/toastStore';

function CreateRoomForm({ onClose, onCreated }) {
  const createRoom = useChatStore((s) => s.createRoom);
  const addToast = useToastStore((s) => s.addToast);

  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [maxMembers, setMaxMembers] = useState('25');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setError('Room name must be between 2 and 60 characters.');
      return;
    }

    const parsedMax = Number(maxMembers);
    if (!Number.isInteger(parsedMax) || parsedMax < 2 || parsedMax > 50) {
      setError('Max members must be between 2 and 50.');
      return;
    }

    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);

    setBusy(true);
    try {
      const room = await createRoom({
        name: trimmedName,
        topic: topic.trim(),
        tags,
        visibility,
        maxMembers: parsedMax,
      });
      addToast({
        variant: 'success',
        title: 'Study room created',
        description:
          visibility === 'private'
            ? 'Share the invite code from Room info to invite peers.'
            : `${room.name} is now open for members.`,
      });
      onCreated?.(room);
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not create study room.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Input
        label="Room name"
        placeholder="e.g. React & TypeScript Builders"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
        required
      />

      <Textarea
        label="Topic (optional)"
        placeholder="What will members study or build together?"
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        rows={2}
        maxLength={200}
      />

      <Input
        label="Tags (optional)"
        placeholder="react, typescript, algorithms"
        hint="Comma-separated, up to 5 tags."
        value={tagsRaw}
        onChange={(e) => setTagsRaw(e.target.value)}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Select
          label="Visibility"
          value={visibility}
          onChange={(e) => setVisibility(e.target.value)}
          options={[
            { value: 'public', label: 'Public (anyone can browse)' },
            { value: 'private', label: 'Private (invite code only)' },
          ]}
        />

        <Input
          label="Max members"
          type="number"
          min={2}
          max={50}
          value={maxMembers}
          onChange={(e) => setMaxMembers(e.target.value)}
        />
      </div>

      {error && (
        <p className="text-xs text-danger-text" role="alert">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          Create room
        </Button>
      </div>
    </form>
  );
}

export function CreateRoomModal({ open, onClose, onCreated }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create study room"
      description="Start a focused space to learn and collaborate in real time."
    >
      {open && (
        <CreateRoomForm
          key="create-room-form"
          onClose={onClose}
          onCreated={onCreated}
        />
      )}
    </Modal>
  );
}

function BrowseRoomsContent({ onClose, onOpenRoom }) {
  const browseRooms = useChatStore((s) => s.browseRooms);
  const joinPublicRoom = useChatStore((s) => s.joinPublicRoom);
  const addToast = useToastStore((s) => s.addToast);

  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [page, setPage] = useState(1);
  const [rooms, setRooms] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState(null);

  const fetchList = useCallback(
    async (nextQ, nextTag, nextPage) => {
      setLoading(true);
      try {
        const data = await browseRooms({
          q: nextQ,
          tag: nextTag,
          page: nextPage,
          limit: 8,
        });
        setRooms(data.rooms || []);
        setTotalPages(data.pagination?.totalPages || 1);
      } catch (err) {
        addToast({
          variant: 'danger',
          title: 'Could not load study rooms',
          description: err?.message || 'Please try again.',
        });
      } finally {
        setLoading(false);
      }
    },
    [browseRooms, addToast],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchList(q, tag, page);
    }, 250);
    return () => clearTimeout(timer);
  }, [q, tag, page, fetchList]);

  const handleJoin = async (room) => {
    if (room.isMember) {
      onOpenRoom?.(room.id);
      onClose();
      return;
    }

    setJoiningId(room.id);
    try {
      const joined = await joinPublicRoom(room.id);
      addToast({
        variant: 'success',
        title: `Joined ${joined.name}`,
      });
      onOpenRoom?.(joined.id);
      onClose();
    } catch (err) {
      addToast({
        variant: 'danger',
        title: 'Could not join room',
        description: err?.message || 'The room may be full or unavailable.',
      });
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Search rooms"
          placeholder="Name or topic..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          leftIcon={<Search className="h-4 w-4" />}
        />
        <Input
          label="Filter by tag"
          placeholder="e.g. react"
          value={tag}
          onChange={(e) => {
            setTag(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <div className="max-h-[360px] overflow-y-auto flex flex-col gap-3 pr-1">
        {loading ? (
          <div className="flex flex-col gap-3 py-4">
            <SkeletonText lines={3} />
            <SkeletonText lines={3} />
          </div>
        ) : rooms.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No public rooms found"
            description="Try clearing your search or create a new study room."
          />
        ) : (
          rooms.map((room) => {
            const isFull = room.memberCount >= room.maxMembers && !room.isMember;
            return (
              <div
                key={room.id}
                className="rounded-lg border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex flex-col gap-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-semibold text-foreground truncate">
                      {room.name}
                    </h3>
                    <Badge variant="neutral">
                      {room.memberCount}/{room.maxMembers}
                    </Badge>
                  </div>
                  {room.topic && (
                    <p className="text-xs text-muted line-clamp-2">
                      {room.topic}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] text-muted">
                      Led by {room.ownerName}
                    </span>
                    {room.tags?.map((t) => (
                      <Badge key={t} variant="accent">
                        {t}
                      </Badge>
                    ))}
                  </div>
                </div>

                <Button
                  type="button"
                  variant={room.isMember ? 'secondary' : 'primary'}
                  size="sm"
                  disabled={isFull}
                  loading={joiningId === room.id}
                  onClick={() => handleJoin(room)}
                  className="shrink-0"
                >
                  {room.isMember ? 'Open' : isFull ? 'Full' : 'Join room'}
                </Button>
              </div>
            );
          })
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center pt-1">
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}

export function BrowseRoomsModal({ open, onClose, onOpenRoom }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Browse public study rooms"
      description="Join an active public room to chat with peers working on similar topics."
    >
      {open && (
        <BrowseRoomsContent
          key="browse-rooms"
          onClose={onClose}
          onOpenRoom={onOpenRoom}
        />
      )}
    </Modal>
  );
}

function JoinByCodeForm({ onClose, onOpenRoom }) {
  const joinRoomByCode = useChatStore((s) => s.joinRoomByCode);
  const addToast = useToastStore((s) => s.addToast);

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) {
      setError('Enter the invite code shared by the room owner.');
      return;
    }

    setBusy(true);
    try {
      const room = await joinRoomByCode(clean);
      addToast({
        variant: 'success',
        title: `Joined ${room.name}`,
      });
      onOpenRoom?.(room.id);
      onClose();
    } catch (err) {
      setError(
        err?.message ||
          'Unable to join room. The invite code may be invalid, expired, or the room is full.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Input
        label="Invite code"
        placeholder="e.g. A7K9P2M4Q8"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        leftIcon={<Lock className="h-4 w-4" />}
        maxLength={16}
        required
      />

      {error && (
        <p className="text-xs text-danger-text" role="alert">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          Join room
        </Button>
      </div>
    </form>
  );
}

export function JoinByCodeModal({ open, onClose, onOpenRoom }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Join with invite code"
      description="Enter the 10-character code for a private study room."
    >
      {open && (
        <JoinByCodeForm
          key="join-by-code"
          onClose={onClose}
          onOpenRoom={onOpenRoom}
        />
      )}
    </Modal>
  );
}
