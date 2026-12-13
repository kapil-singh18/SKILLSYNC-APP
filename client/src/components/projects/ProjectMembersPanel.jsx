import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Modal,
} from '../ui';

export function ProjectMembersPanel({
  project,
  currentUserId,
  pendingRequests = [],
  pendingInvites = [],
  onOpenInviteModal,
  onAcceptRequest,
  onDeclineRequest,
  onCancelInvite,
  onRemoveMember,
}) {
  const isOwner = project?.owner === currentUserId;
  const isActive = project?.status === 'active';
  const members = Array.isArray(project?.members) ? project.members : [];
  const isFull = members.length >= (project?.maxMembers || 8);

  const [removeTarget, setRemoveTarget] = useState(null);
  const [busyId, setBusyId] = useState('');

  const handleAction = async (id, fn) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {isOwner && project?.hasBlockConflicts && (
        <div
          role="alert"
          className="rounded-lg border border-warning bg-warning-subtle px-4 py-3 flex items-start gap-3 text-sm text-warning-foreground"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">Blocked member relationship detected</p>
            <p className="text-xs opacity-90">
              Two or more members in this project have blocked each other. Members remain on the team unless removed.
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>
                Team members{' '}
                <span className="font-mono tabular-nums text-muted text-sm font-normal">
                  ({members.length}/{project?.maxMembers})
                </span>
              </CardTitle>
            </div>
            {isOwner && isActive && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isFull}
                onClick={onOpenInviteModal}
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{isFull ? 'Team full' : 'Invite connection'}</span>
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="pb-6 flex flex-col gap-2.5">
          {members.map((member) => {
            const u = member.user;
            if (!u) return null;
            const memberIsOwner = member.role === 'owner' || u.id === project.owner;
            return (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-subtle bg-surface-raised px-4 py-3"
              >
                <Link
                  to={`/u/${u.id}`}
                  className="flex items-center gap-3 min-w-0 flex-1"
                >
                  <div className="relative shrink-0">
                    <Avatar src={u.avatar?.url || ''} name={u.name} size="sm" />
                    {u.online && (
                      <span
                        aria-label="Online"
                        className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-surface-raised"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-foreground truncate">
                        {u.name}
                        {u.id === currentUserId ? ' (You)' : ''}
                      </span>
                      <Badge variant={memberIsOwner ? 'accent' : 'neutral'}>
                        {memberIsOwner ? 'Owner' : 'Member'}
                      </Badge>
                      {isOwner && member.hasBlockWarning && (
                        <Badge variant="warning">Block warning</Badge>
                      )}
                    </div>
                    {u.headline && (
                      <p className="text-xs text-muted truncate">{u.headline}</p>
                    )}
                  </div>
                </Link>

                {isOwner && isActive && !memberIsOwner && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRemoveTarget(u)}
                    className="text-danger-text hover:bg-danger-subtle shrink-0"
                  >
                    <UserMinus className="h-4 w-4" aria-hidden="true" />
                    <span>Remove</span>
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {isOwner && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                Join requests{' '}
                <span className="font-mono tabular-nums text-muted text-sm font-normal">
                  ({pendingRequests.length})
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-6 flex flex-col gap-3">
              {pendingRequests.length === 0 ? (
                <p className="text-sm text-muted">No pending join requests.</p>
              ) : (
                pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-md border border-border-subtle bg-surface-raised p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/u/${req.user.id}`}
                        className="flex items-center gap-2.5 min-w-0"
                      >
                        <Avatar
                          src={req.user.avatar?.url || ''}
                          name={req.user.name}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {req.user.name}
                          </p>
                          {req.user.headline && (
                            <p className="text-xs text-muted truncate">
                              {req.user.headline}
                            </p>
                          )}
                        </div>
                      </Link>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={!isActive || isFull || busyId === req.id}
                          loading={busyId === req.id}
                          onClick={() =>
                            handleAction(req.id, () => onAcceptRequest(req.id))
                          }
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Accept</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busyId === req.id}
                          onClick={() =>
                            handleAction(req.id, () => onDeclineRequest(req.id))
                          }
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Decline</span>
                        </Button>
                      </div>
                    </div>
                    {req.message && (
                      <p className="text-xs text-muted border-l-2 border-border pl-2.5">
                        {req.message}
                      </p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Sent invitations{' '}
                <span className="font-mono tabular-nums text-muted text-sm font-normal">
                  ({pendingInvites.length})
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-6 flex flex-col gap-3">
              {pendingInvites.length === 0 ? (
                <p className="text-sm text-muted">No pending invitations.</p>
              ) : (
                pendingInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-md border border-border-subtle bg-surface-raised p-3.5 flex items-center justify-between gap-3"
                  >
                    <Link
                      to={`/u/${inv.user.id}`}
                      className="flex items-center gap-2.5 min-w-0"
                    >
                      <Avatar
                        src={inv.user.avatar?.url || ''}
                        name={inv.user.name}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {inv.user.name}
                        </p>
                        {inv.message && (
                          <p className="text-xs text-muted truncate">
                            {inv.message}
                          </p>
                        )}
                      </div>
                    </Link>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busyId === inv.id}
                      onClick={() =>
                        handleAction(inv.id, () => onCancelInvite(inv.id))
                      }
                    >
                      Cancel
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => !busyId && setRemoveTarget(null)}
        size="sm"
        title={`Remove ${removeTarget?.name || 'member'}?`}
        description="Their open tasks will become unassigned and they will be removed from the linked team chat room."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={Boolean(busyId)}
              onClick={() => setRemoveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={busyId === removeTarget?.id}
              onClick={async () => {
                if (!removeTarget) return;
                await handleAction(removeTarget.id, () =>
                  onRemoveMember(removeTarget.id),
                );
                setRemoveTarget(null);
              }}
            >
              Remove member
            </Button>
          </>
        }
      />
    </div>
  );
}
