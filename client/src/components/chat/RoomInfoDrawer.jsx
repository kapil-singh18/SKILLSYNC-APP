import { useState } from 'react';
import {
  Archive,
  ArrowRightLeft,
  Check,
  Copy,
  LogOut,
  Pencil,
  RefreshCw,
  UserMinus,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Avatar,
  Badge,
  Button,
  Drawer,
  Input,
  Modal,
  Select,
  Textarea,
} from '../ui';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useToastStore } from '../../store/toastStore';

function EditRoomForm({ room, onDone }) {
  const updateRoom = useChatStore((s) => s.updateRoom);
  const addToast = useToastStore((s) => s.addToast);

  const [name, setName] = useState(room.name || '');
  const [topic, setTopic] = useState(room.topic || '');
  const [tagsRaw, setTagsRaw] = useState((room.tags || []).join(', '));
  const [visibility, setVisibility] = useState(room.visibility || 'public');
  const [maxMembers, setMaxMembers] = useState(String(room.maxMembers || 25));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    const parsedMax = Number(maxMembers);
    if (!Number.isInteger(parsedMax) || parsedMax < room.memberCount || parsedMax > 50) {
      setError(
        `Max members must be between ${room.memberCount} (current members) and 50.`,
      );
      return;
    }

    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);

    setBusy(true);
    try {
      await updateRoom(room.id, {
        name: name.trim(),
        topic: topic.trim(),
        tags,
        visibility,
        maxMembers: parsedMax,
      });
      addToast({ variant: 'success', title: 'Room updated' });
      onDone();
    } catch (err) {
      setError(err?.message || 'Could not update room.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-3 p-3 rounded-lg border border-border bg-surface">
      <Input
        label="Room name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
        required
      />
      <Textarea
        label="Topic"
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        rows={2}
        maxLength={200}
      />
      <Input
        label="Tags"
        value={tagsRaw}
        onChange={(e) => setTagsRaw(e.target.value)}
        hint="Comma-separated, max 5."
      />
      <Select
        label="Visibility"
        value={visibility}
        onChange={(e) => setVisibility(e.target.value)}
        options={[
          { value: 'public', label: 'Public' },
          { value: 'private', label: 'Private' },
        ]}
      />
      <Input
        label="Max members"
        type="number"
        min={room.memberCount}
        max={50}
        value={maxMembers}
        onChange={(e) => setMaxMembers(e.target.value)}
      />
      {error && (
        <p className="text-xs text-danger-text" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={busy}>
          Save
        </Button>
      </div>
    </form>
  );
}

export function RoomInfoDrawer({ open, onClose, roomId }) {
  const authUser = useAuthStore((s) => s.user);
  const addToast = useToastStore((s) => s.addToast);

  const room = useChatStore((s) => (roomId ? s.roomDetailsById[roomId] : null));
  const presenceByUser = useChatStore((s) => s.presenceByUser);
  const regenerateRoomCode = useChatStore((s) => s.regenerateRoomCode);
  const removeRoomMember = useChatStore((s) => s.removeRoomMember);
  const transferRoomOwnership = useChatStore((s) => s.transferRoomOwnership);
  const leaveRoom = useChatStore((s) => s.leaveRoom);
  const archiveRoom = useChatStore((s) => s.archiveRoom);

  const [editing, setEditing] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [regenModalOpen, setRegenModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!room) {
    return (
      <Drawer open={open} onClose={onClose} side="right" title="Room info">
        <div className="p-4 text-sm text-muted">Loading room details...</div>
      </Drawer>
    );
  }

  const isLinkedProject = Boolean(room.linkedProject);
  const isOwner = room.owner === authUser?.id;
  const members = Array.isArray(room.members) ? room.members : [];
  const otherMembers = members.filter((m) => m.user?.id !== authUser?.id);

  const handleCopyCode = async () => {
    if (!room.inviteCode) return;
    try {
      await navigator.clipboard.writeText(room.inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      addToast({
        variant: 'warning',
        title: 'Copy manually',
        description: `Invite code: ${room.inviteCode}`,
      });
    }
  };

  const handleRegenerateCode = async () => {
    setBusy(true);
    try {
      await regenerateRoomCode(room.id);
      setRegenModalOpen(false);
      addToast({ variant: 'success', title: 'New invite code generated' });
    } catch (err) {
      addToast({
        variant: 'danger',
        title: 'Failed to regenerate code',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!removeTarget) return;
    setBusy(true);
    try {
      await removeRoomMember(room.id, removeTarget.id);
      setRemoveTarget(null);
      addToast({ variant: 'success', title: `${removeTarget.name} removed` });
    } catch (err) {
      addToast({
        variant: 'danger',
        title: 'Could not remove member',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTransferOwnership = async () => {
    if (!transferTargetId) return;
    setBusy(true);
    try {
      await transferRoomOwnership(room.id, transferTargetId);
      setTransferModalOpen(false);
      setTransferTargetId('');
      addToast({ variant: 'success', title: 'Ownership transferred' });
    } catch (err) {
      addToast({
        variant: 'danger',
        title: 'Could not transfer ownership',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = async () => {
    setBusy(true);
    try {
      await leaveRoom(room.id);
      setLeaveModalOpen(false);
      onClose();
      addToast({ variant: 'info', title: `Left ${room.name}` });
    } catch (err) {
      addToast({
        variant: 'danger',
        title: 'Could not leave room',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveRoom = async () => {
    setBusy(true);
    try {
      await archiveRoom(room.id);
      setArchiveModalOpen(false);
      onClose();
      addToast({ variant: 'info', title: `${room.name} archived` });
    } catch (err) {
      addToast({
        variant: 'danger',
        title: 'Could not archive room',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={() => {
          setEditing(false);
          onClose();
        }}
        side="right"
        title="Room details"
        className="w-80 sm:w-96"
      >
        <div className="p-4 flex flex-col gap-6">
          {/* Room header metadata */}
          {editing ? (
            <EditRoomForm
              key={`${room.id}-${room.updatedAt}`}
              room={room}
              onDone={() => setEditing(false)}
            />
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-foreground">
                  {room.name}
                </h3>
                <Badge variant="neutral" className="capitalize">
                  {room.visibility}
                </Badge>
              </div>
              {room.topic && (
                <p className="text-sm text-muted leading-relaxed">{room.topic}</p>
              )}
              {room.tags?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {room.tags.map((t) => (
                    <Badge key={t} variant="accent">
                      {t}
                    </Badge>
                  ))}
                </div>
              )}
              {isLinkedProject && (
                <div className="mt-2 rounded-md border border-border bg-surface p-3 flex flex-col gap-2">
                  <p className="text-xs text-muted">
                    This chat room is linked to a team project. Manage members, title, and settings on the project page.
                  </p>
                  <Link
                    to={`/projects/${room.linkedProject}`}
                    onClick={onClose}
                    className="text-xs font-medium text-accent-text hover:underline self-start"
                  >
                    Open project workspace
                  </Link>
                </div>
              )}
              {isOwner && !isLinkedProject && (
                <div className="pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit room settings</span>
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Private Room Invite Code (owner-only) */}
          {isOwner && !isLinkedProject && room.visibility === 'private' && room.inviteCode && (
            <div className="rounded-lg border border-border bg-surface p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">
                  Private invite code
                </span>
                <button
                  type="button"
                  onClick={() => setRegenModalOpen(true)}
                  className="inline-flex items-center gap-1 text-xs text-accent-text hover:underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Regenerate</span>
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-md bg-surface-raised border border-border px-3 py-2">
                <code className="font-mono text-sm font-semibold tracking-wider text-foreground">
                  {room.inviteCode}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyCode}
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-success-foreground" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Members List */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-semibold text-foreground">
                Members ({members.length} / {room.maxMembers})
              </h4>
            </div>
            <div className="flex flex-col gap-2">
              {members.map((member) => {
                const u = member.user;
                if (!u) return null;
                const online = Boolean(presenceByUser[u.id] ?? u.online);
                const memberIsOwner = member.role === 'owner' || u.id === room.owner;
                return (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface px-3 py-2"
                  >
                    <Link
                      to={`/u/${u.id}`}
                      className="flex items-center gap-2.5 min-w-0 flex-1"
                    >
                      <div className="relative shrink-0">
                        <Avatar src={u.avatar?.url || ''} name={u.name} size="sm" />
                        {online && (
                          <span
                            aria-label="Online"
                            className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-surface"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {u.name}
                          {u.id === authUser?.id ? ' (You)' : ''}
                        </p>
                        {memberIsOwner && (
                          <Badge variant="accent">Owner</Badge>
                        )}
                      </div>
                    </Link>

                    {isOwner && !isLinkedProject && !memberIsOwner && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${u.name}`}
                        onClick={() => setRemoveTarget(u)}
                        className="text-danger-text hover:bg-danger-subtle shrink-0"
                      >
                        <UserMinus className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Transfer Ownership (owner-only if other members exist) */}
          {isOwner && !isLinkedProject && otherMembers.length > 0 && (
            <div className="pt-4 border-t border-border-subtle flex flex-col gap-3">
              <h4 className="font-display text-sm font-semibold text-foreground">
                Transfer ownership
              </h4>
              <div className="flex items-end gap-2">
                <Select
                  label="New owner"
                  placeholder="Select member..."
                  value={transferTargetId}
                  onChange={(e) => setTransferTargetId(e.target.value)}
                  options={otherMembers.map((m) => ({
                    value: m.user.id,
                    label: m.user.name,
                  }))}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!transferTargetId}
                  onClick={() => setTransferModalOpen(true)}
                  className="shrink-0 min-h-[42px]"
                >
                  <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Transfer</span>
                </Button>
              </div>
            </div>
          )}

          {/* Leave / Archive actions */}
          {!isLinkedProject && (
            <div className="pt-4 border-t border-border-subtle flex flex-col gap-2">
              {isOwner ? (
                <>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => setArchiveModalOpen(true)}
                    className="w-full"
                  >
                    <Archive className="h-4 w-4" aria-hidden="true" />
                    <span>Archive room</span>
                  </Button>
                  <p className="text-xs text-muted">
                    To leave without closing the room, transfer ownership to another member first.
                  </p>
                </>
              ) : (
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => setLeaveModalOpen(true)}
                  className="w-full"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Leave room</span>
                </Button>
              )}
            </div>
          )}
        </div>
      </Drawer>

      {/* Confirmations */}
      <Modal
        open={regenModalOpen}
        onClose={() => !busy && setRegenModalOpen(false)}
        size="sm"
        title="Regenerate invite code?"
        description="The current code will stop working immediately for new joins."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setRegenModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={busy}
              onClick={handleRegenerateCode}
            >
              Regenerate code
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Existing members stay in the room.
        </p>
      </Modal>

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => !busy && setRemoveTarget(null)}
        size="sm"
        title={`Remove ${removeTarget?.name || 'member'}?`}
        description="They will lose access to this study room immediately."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setRemoveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={busy}
              onClick={handleRemoveMember}
            >
              Remove member
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          They can rejoin later only if the room allows it and no block is active.
        </p>
      </Modal>

      <Modal
        open={transferModalOpen}
        onClose={() => !busy && setTransferModalOpen(false)}
        size="sm"
        title="Transfer room ownership?"
        description="You will become a regular member and lose owner controls."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setTransferModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={busy}
              onClick={handleTransferOwnership}
            >
              Confirm transfer
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Only the new owner will be able to edit settings, remove members, or archive the room.
        </p>
      </Modal>

      <Modal
        open={leaveModalOpen}
        onClose={() => !busy && setLeaveModalOpen(false)}
        size="sm"
        title={`Leave ${room.name}?`}
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setLeaveModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={busy}
              onClick={handleLeaveRoom}
            >
              Leave room
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          You will no longer receive messages from this study room.
        </p>
      </Modal>

      <Modal
        open={archiveModalOpen}
        onClose={() => !busy && setArchiveModalOpen(false)}
        size="sm"
        title={`Archive ${room.name}?`}
        description="This closes the room for all members and cannot be undone."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setArchiveModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={busy}
              onClick={handleArchiveRoom}
            >
              Archive room
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          All members will be removed from the active chat immediately.
        </p>
      </Modal>
    </>
  );
}
