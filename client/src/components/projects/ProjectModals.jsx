import { useEffect, useMemo, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { listConnectionsApi } from '../../api/connections';
import {
  Avatar,
  Badge,
  Button,
  Input,
  Modal,
  Select,
  SkeletonText,
  Textarea,
} from '../ui';

export function JoinRequestModal(props) {
  if (!props.open) return null;
  return <JoinRequestModalContent {...props} />;
}

function JoinRequestModalContent({ open, onClose, projectTitle, onSubmit }) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit(message.trim());
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to send join request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose?.()}
      size="sm"
      title={`Request to join "${projectTitle || 'project'}"`}
      description="Introduce yourself and share what skills or tasks you want to contribute."
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="join-request-form"
            variant="primary"
            loading={busy}
          >
            Send request
          </Button>
        </>
      }
    >
      <form id="join-request-form" onSubmit={handleSubmit} className="flex flex-col gap-3">
        <Textarea
          label="Note to owner (optional)"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={3}
          maxLength={300}
          placeholder="Hi! I have experience with Node.js and would love to help with the API tasks."
        />
        {error && (
          <p className="text-xs text-danger-text" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

export function InviteConnectionModal(props) {
  if (!props.open) return null;
  return <InviteConnectionModalContent {...props} />;
}

function InviteConnectionModalContent({
  open,
  onClose,
  project,
  pendingInvites = [],
  onInvite,
}) {
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listConnectionsApi({ status: 'accepted', limit: 50 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res?.items) ? res.items : [];
        setConnections(rows);
      })
      .catch(() => {
        if (!active) return;
        setConnections([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const memberIds = useMemo(
    () => new Set((project?.members || []).map((m) => m.user?.id).filter(Boolean)),
    [project?.members],
  );
  const pendingUserIds = useMemo(
    () => new Set((pendingInvites || []).map((i) => i.user?.id).filter(Boolean)),
    [pendingInvites],
  );

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const seen = new Set();
    const out = [];
    for (const conn of connections) {
      const peer = conn.otherUser;
      if (!peer?.id || seen.has(peer.id)) continue;
      seen.add(peer.id);
      if (memberIds.has(peer.id)) continue;
      if (q && !peer.name?.toLowerCase().includes(q)) continue;
      out.push({
        ...peer,
        alreadyInvited: pendingUserIds.has(peer.id),
      });
    }
    return out;
  }, [connections, memberIds, pendingUserIds, search]);

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!selectedUser) return;
    setError('');
    setBusy(true);
    try {
      await onInvite({
        userId: selectedUser.id,
        message: message.trim(),
      });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to send invitation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose?.()}
      size="md"
      title="Invite a connection"
      description="Invite someone from your accepted network connections to join this project team."
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="invite-connection-form"
            variant="primary"
            disabled={!selectedUser}
            loading={busy}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Send invitation</span>
          </Button>
        </>
      }
    >
      <form id="invite-connection-form" onSubmit={handleSendInvite} className="flex flex-col gap-4">
        <Input
          label="Search accepted connections"
          leftIcon={<Search className="h-4 w-4" />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by name..."
        />

        <div className="max-h-52 overflow-y-auto rounded-md border border-border bg-surface p-2 flex flex-col gap-1.5">
          {loading ? (
            <div className="p-2">
              <SkeletonText lines={3} />
            </div>
          ) : candidates.length === 0 ? (
            <p className="text-xs text-muted p-3 text-center">
              No eligible connections available to invite.
            </p>
          ) : (
            candidates.map((peer) => {
              const isSelected = selectedUser?.id === peer.id;
              return (
                <button
                  key={peer.id}
                  type="button"
                  disabled={peer.alreadyInvited}
                  onClick={() => setSelectedUser(peer)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-md text-left border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-accent-subtle border-accent text-foreground'
                      : 'bg-surface-raised border-border-subtle hover:border-border'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      src={peer.avatar?.url || ''}
                      name={peer.name}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {peer.name}
                      </p>
                      {peer.profile?.headline && (
                        <p className="text-xs text-muted truncate">
                          {peer.profile.headline}
                        </p>
                      )}
                    </div>
                  </div>
                  {peer.alreadyInvited ? (
                    <Badge variant="neutral">Invited</Badge>
                  ) : isSelected ? (
                    <Badge variant="accent">Selected</Badge>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        <Textarea
          label="Invitation note (optional)"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={2}
          maxLength={300}
          placeholder="Add context on what we are building together..."
        />

        {error && (
          <p className="text-xs text-danger-text" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

export function TransferOwnershipModal(props) {
  if (!props.open) return null;
  return <TransferOwnershipModalContent {...props} />;
}

function TransferOwnershipModalContent({ open, onClose, project, onTransfer }) {
  const otherMembers = useMemo(
    () =>
      (project?.members || []).filter(
        (m) => m.user?.id && m.user.id !== project?.owner,
      ),
    [project],
  );

  const [targetUserId, setTargetUserId] = useState(
    () => otherMembers[0]?.user?.id || '',
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const resolvedTargetId =
    targetUserId && otherMembers.some((m) => m.user.id === targetUserId)
      ? targetUserId
      : otherMembers[0]?.user?.id || '';

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!resolvedTargetId) return;
    setError('');
    setBusy(true);
    try {
      await onTransfer(resolvedTargetId);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to transfer ownership.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose?.()}
      size="sm"
      title="Transfer project ownership"
      description="This will grant full owner controls for the project and its linked team chat room."
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="transfer-ownership-form"
            variant="primary"
            disabled={!resolvedTargetId}
            loading={busy}
          >
            Transfer ownership
          </Button>
        </>
      }
    >
      <form id="transfer-ownership-form" onSubmit={handleConfirm} className="flex flex-col gap-3">
        {otherMembers.length === 0 ? (
          <p className="text-sm text-muted">
            Add at least one member before transferring ownership.
          </p>
        ) : (
          <Select
            label="Select new owner"
            value={resolvedTargetId}
            onChange={(e) => setTargetUserId(e.target.value)}
            options={otherMembers.map((m) => ({
              value: m.user.id,
              label: m.user.name,
            }))}
          />
        )}
        {error && (
          <p className="text-xs text-danger-text" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

export function DeleteProjectModal(props) {
  if (!props.open) return null;
  return <DeleteProjectModalContent {...props} />;
}

function DeleteProjectModalContent({ open, onClose, projectTitle, onDelete }) {
  const [confirmTitle, setConfirmTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const exactMatch = confirmTitle.trim() === (projectTitle || '').trim();

  const handleDelete = async (e) => {
    e.preventDefault();
    if (!exactMatch) {
      setError('Type the exact project title to confirm deletion.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await onDelete(confirmTitle.trim());
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to delete project.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose?.()}
      size="sm"
      title="Delete project permanently?"
      description="All tasks, pending invitations, and the linked team chat room will be permanently removed or archived."
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="delete-project-form"
            variant="danger"
            disabled={!exactMatch}
            loading={busy}
          >
            Delete project
          </Button>
        </>
      }
    >
      <form id="delete-project-form" onSubmit={handleDelete} className="flex flex-col gap-3">
        <p className="text-xs text-muted">
          Type <span className="font-semibold text-foreground">{projectTitle}</span> to confirm:
        </p>
        <Input
          value={confirmTitle}
          onChange={(e) => setConfirmTitle(e.target.value)}
          placeholder={projectTitle}
          autoFocus
        />
        {error && (
          <p className="text-xs text-danger-text" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

export function LeaveProjectModal(props) {
  if (!props.open) return null;
  return <LeaveProjectModalContent {...props} />;
}

function LeaveProjectModalContent({ open, onClose, projectTitle, onLeave }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    setError('');
    setBusy(true);
    try {
      await onLeave();
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to leave project.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose?.()}
      size="sm"
      title={`Leave "${projectTitle}"?`}
      description="Your open assigned tasks will be unassigned and you will lose access to the linked team chat room."
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={busy}
            onClick={handleConfirm}
          >
            Leave project
          </Button>
        </>
      }
    >
      {error && (
        <p className="text-xs text-danger-text" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
