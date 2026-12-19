import { Ban, CheckCircle2, KeyRound, ShieldAlert, UserX } from 'lucide-react';
import { AUDIT_ACTION_META } from '../../api/admin';
import {
  Avatar,
  Badge,
  Button,
  Drawer,
  ErrorState,
  Skeleton,
  SkeletonText,
} from '../ui';

function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '—';
  }
}

export function UserDetailDrawer({
  open,
  onClose,
  detail,
  status,
  error,
  onRetry,
  onTriggerAction,
  mutating = false,
}) {
  const user = detail?.user || null;
  const stats = detail?.stats || null;
  const recentAudit = detail?.recentAudit || [];
  const isTargetAdmin = user?.role === 'admin';

  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="right"
      title="User account summary"
      className="!w-full sm:!w-[28rem] !max-w-[95vw]"
    >
      <div className="p-5 flex flex-col gap-6">
        {status === 'loading' ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="h-12 w-12 rounded-full" />
              <div className="flex-1 flex flex-col gap-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-52" />
              </div>
            </div>
            <SkeletonText lines={4} />
          </div>
        ) : status === 'error' ? (
          <ErrorState
            title="Could not load user"
            description={error || 'Unable to fetch user metadata.'}
            onRetry={onRetry}
          />
        ) : user ? (
          <>
            <div className="flex items-start gap-3">
              <Avatar src={user.avatarUrl || ''} name={user.name} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-semibold text-foreground truncate">
                    {user.name}
                  </h3>
                  <Badge variant="accent" className="capitalize">
                    {user.role}
                  </Badge>
                  <Badge variant={user.isActive ? 'success' : 'danger'}>
                    {user.isActive ? 'Active' : 'Suspended'}
                  </Badge>
                </div>
                <p className="text-sm text-muted truncate mt-0.5">{user.email}</p>
                {user.headline && (
                  <p className="text-xs text-muted mt-1">{user.headline}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface p-3.5 text-xs">
              <div>
                <p className="text-muted">Email verified</p>
                <p className="font-medium text-foreground mt-0.5">
                  {user.emailVerified ? 'Verified' : 'Unverified'}
                </p>
              </div>
              <div>
                <p className="text-muted">Profile completeness</p>
                <p className="font-mono tabular-nums font-semibold text-foreground mt-0.5">
                  {user.completenessPercent ?? 0}%
                </p>
              </div>
              <div>
                <p className="text-muted">Joined</p>
                <p className="font-mono tabular-nums text-foreground mt-0.5">
                  {formatDateTime(user.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-muted">Last login</p>
                <p className="font-mono tabular-nums text-foreground mt-0.5">
                  {formatDateTime(user.lastLoginAt)}
                </p>
              </div>
              <div>
                <p className="text-muted">Session version</p>
                <p className="font-mono tabular-nums text-foreground mt-0.5">
                  v{user.tokenVersion ?? 0}
                </p>
              </div>
              {user.role === 'mentor' && (
                <div>
                  <p className="text-muted">Accepting mentees</p>
                  <p className="font-medium text-foreground mt-0.5">
                    {user.acceptingMentees ? 'Yes' : 'Disabled'}
                  </p>
                </div>
              )}
            </div>

            {stats && (
              <div className="flex flex-col gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Activity counts
                </h4>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-md border border-border-subtle bg-surface p-3">
                    <span className="text-muted block">Connections</span>
                    <span className="font-mono tabular-nums text-base font-semibold text-foreground">
                      {stats.connectionsCount}
                    </span>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface p-3">
                    <span className="text-muted block">Projects</span>
                    <span className="font-mono tabular-nums text-base font-semibold text-foreground">
                      {stats.projectsCount}
                    </span>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface p-3">
                    <span className="text-muted block">Applications</span>
                    <span className="font-mono tabular-nums text-base font-semibold text-foreground">
                      {stats.applicationsCount}
                    </span>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface p-3">
                    <span className="text-muted block">Reports filed / received</span>
                    <span className="font-mono tabular-nums text-base font-semibold text-foreground">
                      {stats.reportsFiledCount} /{' '}
                      {stats.reportsAgainstUserOpportunitiesCount}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Moderation actions
              </h4>
              {isTargetAdmin ? (
                <div className="rounded-md border border-border bg-surface p-3 flex items-center gap-2 text-xs text-muted">
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Admin accounts cannot be moderated from this panel.</span>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={mutating}
                    onClick={() => onTriggerAction('revoke-sessions', user)}
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>Revoke sessions</span>
                  </Button>

                  {user.role === 'mentor' && user.acceptingMentees && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={mutating}
                      onClick={() => onTriggerAction('disable-mentor', user)}
                    >
                      <UserX className="h-4 w-4" aria-hidden="true" />
                      <span>Disable mentee intake</span>
                    </Button>
                  )}

                  {user.isActive ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      disabled={mutating}
                      onClick={() => onTriggerAction('suspend', user)}
                    >
                      <Ban className="h-4 w-4" aria-hidden="true" />
                      <span>Suspend user</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={mutating}
                      onClick={() => onTriggerAction('reactivate', user)}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Reactivate user</span>
                    </Button>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Recent audit history
              </h4>
              {recentAudit.length === 0 ? (
                <p className="text-xs text-muted">No admin actions recorded for this user.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {recentAudit.map((entry) => {
                    const meta = AUDIT_ACTION_META[entry.action] || {
                      label: entry.action,
                      variant: 'neutral',
                    };
                    return (
                      <div
                        key={entry.id}
                        className="rounded-md border border-border-subtle bg-surface p-3 flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                          <span className="text-[11px] font-mono tabular-nums text-muted">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                        {entry.reasonText && (
                          <p className="text-xs text-foreground">{entry.reasonText}</p>
                        )}
                        <p className="text-[11px] text-muted">
                          By {entry.actor?.name || 'Admin'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </Drawer>
  );
}
