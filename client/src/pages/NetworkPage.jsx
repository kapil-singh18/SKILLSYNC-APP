import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Ban,
  CalendarClock,
  Check,
  EyeOff,
  MessageSquare,
  Search,
  ShieldOff,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ConnectModal } from '../components/network/ConnectModal';
import { MatchCard } from '../components/network/MatchCard';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Skeleton,
  SkeletonText,
  Tabs,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useConnectionStore } from '../store/connectionStore';
import { useMatchStore } from '../store/matchStore';
import { useSessionStore } from '../store/sessionStore';

const VALID_TABS = new Set(['peers', 'mentors', 'requests', 'connections']);

function formatShortDate(dateStr) {
  if (!dateStr) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(dateStr));
  } catch {
    return '';
  }
}

function MatchCardSkeleton() {
  return (
    <Card>
      <CardContent className="p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 flex-1">
            <Skeleton className="h-12 w-12 rounded-full shrink-0" />
            <div className="flex flex-col gap-2 flex-1">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-56" />
            </div>
          </div>
          <Skeleton className="h-14 w-14 rounded-full shrink-0" />
        </div>
        <SkeletonText lines={2} />
        <div className="flex gap-2">
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
        <div className="flex gap-2 pt-2">
          <Skeleton className="h-9 flex-1 rounded-md" />
          <Skeleton className="h-9 w-24 rounded-md" />
        </div>
      </CardContent>
    </Card>
  );
}

function DiscoverTab({ mode }) {
  const bucket = useMatchStore((s) => s[mode]);
  const fetchDiscover = useMatchStore((s) => s.fetchDiscover);
  const loadMore = useMatchStore((s) => s.loadMore);
  const dismiss = useMatchStore((s) => s.dismiss);
  const resetDismissed = useMatchStore((s) => s.resetDismissed);

  const [skillInput, setSkillInput] = useState(bucket.skill || '');
  const [debouncedSkill, setDebouncedSkill] = useState(bucket.skill || '');
  const [connectTarget, setConnectTarget] = useState(null);
  const [dismissingId, setDismissingId] = useState(null);
  const [resettingDismissed, setResettingDismissed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSkill(skillInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [skillInput]);

  useEffect(() => {
    fetchDiscover({ type: mode, skill: debouncedSkill, page: 1 }).catch(
      () => {},
    );
  }, [fetchDiscover, mode, debouncedSkill]);

  const handleDismiss = async (match) => {
    setDismissingId(match.id);
    try {
      await dismiss(match.id, mode);
    } finally {
      setDismissingId(null);
    }
  };

  const handleResetDismissed = async () => {
    setResettingDismissed(true);
    try {
      await resetDismissed(mode);
    } finally {
      setResettingDismissed(false);
    }
  };

  const isMentorMode = mode === 'mentor';

  return (
    <div className="flex flex-col gap-6">
      {bucket.hiddenFromMatching && (
        <div
          role="status"
          className="rounded-lg border border-warning/40 bg-warning-subtle px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <div className="flex items-center gap-2.5 text-warning-foreground">
            <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Your profile is currently hidden from matching, so others will not see you in discovery.
            </span>
          </div>
          <Link
            to="/profile?tab=account"
            className="text-xs font-medium text-accent-text hover:underline whitespace-nowrap"
          >
            Enable in Profile settings
          </Link>
        </div>
      )}

      {!bucket.needsProfile && (
        <div className="max-w-md">
          <Input
            label={`Filter ${isMentorMode ? 'mentors' : 'peers'} by skill`}
            placeholder="e.g. React, Python, System Design..."
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            leftElement={<Search className="h-4 w-4 text-muted" aria-hidden="true" />}
            rightElement={
              skillInput ? (
                <button
                  type="button"
                  aria-label="Clear skill filter"
                  onClick={() => setSkillInput('')}
                  className="text-muted hover:text-foreground cursor-pointer p-1"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null
            }
          />
        </div>
      )}

      {bucket.status === 'loading' && bucket.items.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <MatchCardSkeleton />
          <MatchCardSkeleton />
          <MatchCardSkeleton />
          <MatchCardSkeleton />
        </div>
      ) : bucket.status === 'error' && bucket.items.length === 0 ? (
        <ErrorState
          title="Could not load recommendations"
          description={bucket.error || 'Please try again.'}
          onRetry={() =>
            fetchDiscover({ type: mode, skill: debouncedSkill, page: 1 }).catch(
              () => {},
            )
          }
        />
      ) : bucket.needsProfile ? (
        <EmptyState
          icon={<UserPlus className="h-6 w-6" />}
          title="Complete your skills or interests first"
          description="Add at least one skill or interest to your profile so SkillSync can match you with compatible peers and mentors."
          action={
            <Link to="/profile?tab=skills">
              <Button variant="primary">Add skills &amp; interests</Button>
            </Link>
          }
        />
      ) : bucket.items.length === 0 ? (
        debouncedSkill ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title={`No ${isMentorMode ? 'mentors' : 'peers'} matched "${debouncedSkill}"`}
            description="Tip: try a broader skill name, clear the filter, or add more availability windows to your profile."
            action={
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSkillInput('')}
              >
                Clear filter
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title={`No ${isMentorMode ? 'mentors' : 'peers'} to show right now`}
            description="Tip: add more skills, learning goals, or availability slots to improve your match score—or restore previously dismissed profiles."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  loading={resettingDismissed}
                  onClick={handleResetDismissed}
                >
                  Reset dismissed
                </Button>
                <Link to="/profile?tab=skills">
                  <Button variant="primary">Update profile</Button>
                </Link>
              </div>
            }
          />
        )
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {bucket.items.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                mode={mode}
                dismissing={dismissingId === match.id}
                onConnect={(m) => setConnectTarget(m)}
                onDismiss={handleDismiss}
              />
            ))}
          </div>

          {bucket.page < bucket.totalPages && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="secondary"
                loading={bucket.loadingMore}
                onClick={() => loadMore(mode)}
              >
                Load more
              </Button>
            </div>
          )}
        </>
      )}

      <ConnectModal
        open={Boolean(connectTarget)}
        onClose={() => setConnectTarget(null)}
        targetUser={connectTarget}
        type={isMentorMode ? 'mentorship' : 'peer'}
      />
    </div>
  );
}

function RequestsTab() {
  const [subTab, setSubTab] = useState('incoming');
  const incoming = useConnectionStore((s) => s.incoming);
  const outgoing = useConnectionStore((s) => s.outgoing);
  const incomingStatus = useConnectionStore((s) => s.incomingStatus);
  const outgoingStatus = useConnectionStore((s) => s.outgoingStatus);
  const mutatingIds = useConnectionStore((s) => s.mutatingIds);
  const accept = useConnectionStore((s) => s.accept);
  const decline = useConnectionStore((s) => s.decline);
  const cancel = useConnectionStore((s) => s.cancel);

  const isIncoming = subTab === 'incoming';
  const loading = isIncoming
    ? incomingStatus === 'loading' && incoming.length === 0
    : outgoingStatus === 'loading' && outgoing.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label="Request direction"
        className="inline-flex items-center gap-1 p-1 rounded-md bg-surface border border-border self-start"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isIncoming}
          onClick={() => setSubTab('incoming')}
          className={`min-h-[36px] px-3.5 py-1.5 rounded-sm text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
            isIncoming
              ? 'bg-surface-raised text-foreground shadow-sm'
              : 'text-muted hover:text-foreground'
          }`}
        >
          Incoming ({incoming.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isIncoming}
          onClick={() => setSubTab('outgoing')}
          className={`min-h-[36px] px-3.5 py-1.5 rounded-sm text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
            !isIncoming
              ? 'bg-surface-raised text-foreground shadow-sm'
              : 'text-muted hover:text-foreground'
          }`}
        >
          Outgoing ({outgoing.length})
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="py-5">
              <SkeletonText lines={2} />
            </CardContent>
          </Card>
        </div>
      ) : isIncoming ? (
        incoming.length === 0 ? (
          <EmptyState
            icon={<UserPlus className="h-6 w-6" />}
            title="No incoming requests"
            description="When peers or learners send you connection or mentorship requests, they will appear here."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {incoming.map((reqItem) => {
              const busy = Boolean(mutatingIds[reqItem.id]);
              return (
                <Card key={reqItem.id}>
                  <CardContent className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <Avatar
                        src={reqItem.user?.avatar?.url || ''}
                        name={reqItem.user?.name}
                        size="md"
                      />
                      <div className="flex flex-col gap-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/u/${reqItem.user?.id}`}
                            className="font-display text-base font-semibold text-foreground hover:text-accent-text truncate"
                          >
                            {reqItem.user?.name}
                          </Link>
                          <Badge variant="accent" className="capitalize">
                            {reqItem.type === 'mentorship'
                              ? 'Mentorship request'
                              : 'Peer connection'}
                          </Badge>
                        </div>

                        {reqItem.user?.headline && (
                          <p className="text-xs text-muted">
                            {reqItem.user.headline}
                          </p>
                        )}

                        {reqItem.message && (
                          <p className="text-sm text-foreground bg-surface-raised border border-border-subtle rounded-md px-3 py-2 mt-1">
                            {reqItem.message}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted pt-1">
                          <span>Sent {formatShortDate(reqItem.createdAt)}</span>
                          <Link
                            to={`/u/${reqItem.user?.id}`}
                            className="text-accent-text hover:underline"
                          >
                            View profile
                          </Link>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => accept(reqItem.id).catch(() => {})}
                      >
                        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Accept</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => decline(reqItem.id).catch(() => {})}
                      >
                        <X className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Decline</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : outgoing.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No outgoing requests"
          description="Requests you send to peers or mentors stay here until they respond."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {outgoing.map((reqItem) => {
            const targetUser = reqItem.user || reqItem.recipient;
            const busy = Boolean(mutatingIds[reqItem.id]);
            return (
              <Card key={reqItem.id}>
                <CardContent className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Avatar
                      src={targetUser?.avatar?.url || ''}
                      name={targetUser?.name}
                      size="md"
                    />
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/u/${targetUser?.id}`}
                          className="font-display text-base font-semibold text-foreground hover:text-accent-text truncate"
                        >
                          {targetUser?.name}
                        </Link>
                        <Badge variant="neutral" className="capitalize">
                          {reqItem.type === 'mentorship'
                            ? 'Mentorship'
                            : 'Peer'}
                        </Badge>
                      </div>

                      {targetUser?.headline && (
                        <p className="text-xs text-muted">
                          {targetUser.headline}
                        </p>
                      )}

                      {reqItem.message && (
                        <p className="text-sm text-muted italic">
                          &ldquo;{reqItem.message}&rdquo;
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted pt-1">
                        <span>Sent {formatShortDate(reqItem.createdAt)}</span>
                        <Link
                          to={`/u/${targetUser?.id}`}
                          className="text-accent-text hover:underline"
                        >
                          View profile
                        </Link>
                      </div>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => cancel(reqItem.id).catch(() => {})}
                  >
                    Cancel request
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ConnectionsTab() {
  const authUser = useAuthStore((s) => s.user);
  const accepted = useConnectionStore((s) => s.accepted);
  const blockedUsers = useConnectionStore((s) => s.blockedUsers);
  const acceptedStatus = useConnectionStore((s) => s.acceptedStatus);
  const remove = useConnectionStore((s) => s.remove);
  const block = useConnectionStore((s) => s.block);
  const unblock = useConnectionStore((s) => s.unblock);
  const bookableMentorIds = useSessionStore((s) => s.bookableMentorIds);
  const fetchBookableMentors = useSessionStore((s) => s.fetchBookableMentors);

  const [removeTarget, setRemoveTarget] = useState(null);
  const [blockTarget, setBlockTarget] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (authUser?.role === 'learner') {
      fetchBookableMentors({ force: true }).catch(() => {});
    }
  }, [authUser?.role, fetchBookableMentors]);

  const bookableSet = new Set(bookableMentorIds);

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setConfirmBusy(true);
    try {
      await remove(removeTarget.id);
      setRemoveTarget(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleConfirmBlock = async () => {
    if (!blockTarget) return;
    setConfirmBusy(true);
    try {
      await block(blockTarget.id);
      setBlockTarget(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {acceptedStatus === 'loading' && accepted.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardContent className="py-5">
              <SkeletonText lines={2} />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-5">
              <SkeletonText lines={2} />
            </CardContent>
          </Card>
        </div>
      ) : accepted.length === 0 ? (
        <EmptyState
          icon={<UserCheck className="h-6 w-6" />}
          title="No connections yet"
          description="Browse Peers or Mentors to connect with people who share your goals and schedule."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accepted.map((conn) => (
            <Card key={conn.id}>
              <CardContent className="p-5 flex flex-col gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <Avatar
                    src={conn.user?.avatar?.url || ''}
                    name={conn.user?.name}
                    size="md"
                  />
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/u/${conn.user?.id}`}
                        className="font-display text-base font-semibold text-foreground hover:text-accent-text truncate"
                      >
                        {conn.user?.name}
                      </Link>
                      <Badge variant="accent" className="capitalize">
                        {conn.type}
                      </Badge>
                    </div>
                    {conn.user?.headline && (
                      <p className="text-xs text-muted line-clamp-1">
                        {conn.user.headline}
                      </p>
                    )}
                    {conn.connectedAt && (
                      <p className="text-xs text-muted">
                        Connected {formatShortDate(conn.connectedAt)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle">
                  <Link to={`/chat?user=${conn.user?.id}`} className="flex-1 min-w-[110px]">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      className="w-full"
                    >
                      <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Message</span>
                    </Button>
                  </Link>
                  {authUser?.role === 'learner' &&
                    conn.type === 'mentorship' &&
                    conn.user?.id &&
                    bookableSet.has(conn.user.id) && (
                      <Link to={`/sessions/book/${conn.user.id}`}>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                        >
                          <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Book a session</span>
                        </Button>
                      </Link>
                    )}
                  <Link to={`/u/${conn.user?.id}`}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                    >
                      View profile
                    </Button>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRemoveTarget(conn)}
                  >
                    <UserMinus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Remove</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-danger-text hover:bg-danger-subtle"
                    onClick={() => setBlockTarget(conn.user)}
                  >
                    <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Block</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <section
        aria-labelledby="blocked-users-heading"
        className="pt-6 border-t border-border-subtle flex flex-col gap-4"
      >
        <div>
          <h2
            id="blocked-users-heading"
            className="font-display text-base font-semibold text-foreground"
          >
            Blocked users
          </h2>
          <p className="text-sm text-muted">
            Blocked members cannot view your profile, appear in your matches, or send you requests.
          </p>
        </div>

        {blockedUsers.length === 0 ? (
          <p className="text-sm text-muted">You have not blocked anyone.</p>
        ) : (
          <div className="flex flex-col gap-2 max-w-2xl">
            {blockedUsers.map((blocked) => (
              <div
                key={blocked.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={blocked.avatar?.url || ''}
                    name={blocked.name}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {blocked.name}
                    </p>
                    {blocked.blockedAt && (
                      <p className="text-xs text-muted">
                        Blocked {formatShortDate(blocked.blockedAt)}
                      </p>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => unblock(blocked.id).catch(() => {})}
                >
                  <ShieldOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Unblock</span>
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => !confirmBusy && setRemoveTarget(null)}
        title="Remove connection?"
        description={
          removeTarget?.user?.name
            ? `Remove ${removeTarget.user.name} from your connections?`
            : 'Remove this connection?'
        }
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={confirmBusy}
              onClick={() => setRemoveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={confirmBusy}
              onClick={handleConfirmRemove}
            >
              Remove connection
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted leading-relaxed">
          You can always send a new connection request later if you decide to reconnect.
        </p>
      </Modal>

      <Modal
        open={Boolean(blockTarget)}
        onClose={() => !confirmBusy && setBlockTarget(null)}
        title={`Block ${blockTarget?.name || 'user'}?`}
        description="Blocking immediately removes your connection and hides your profile from them."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={confirmBusy}
              onClick={() => setBlockTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={confirmBusy}
              onClick={handleConfirmBlock}
            >
              Block user
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted leading-relaxed">
          Any pending requests or active connections between you and {blockTarget?.name || 'this user'} will be removed. You can unblock them later from this section.
        </p>
      </Modal>
    </div>
  );
}

export default function NetworkPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab = VALID_TABS.has(rawTab) ? rawTab : 'peers';

  const counts = useConnectionStore((s) => s.counts);
  const fetchAll = useConnectionStore((s) => s.fetchAll);

  useEffect(() => {
    fetchAll().catch(() => {});
  }, [fetchAll]);

  const handleTabChange = (nextTab) => {
    if (VALID_TABS.has(nextTab)) {
      setSearchParams({ tab: nextTab }, { replace: true });
    }
  };

  const tabItems = [
    {
      value: 'peers',
      label: 'Peers',
      content: <DiscoverTab mode="peer" />,
    },
    {
      value: 'mentors',
      label: 'Mentors',
      content: <DiscoverTab mode="mentor" />,
    },
    {
      value: 'requests',
      label:
        counts.incomingPending > 0
          ? `Requests (${counts.incomingPending})`
          : 'Requests',
      content: <RequestsTab />,
    },
    {
      value: 'connections',
      label:
        counts.accepted > 0
          ? `Connections (${counts.accepted})`
          : 'Connections',
      content: <ConnectionsTab />,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-6">
      <PageHeader
        eyebrow="Community"
        title="Network"
        description="Discover compatible learning peers and mentors, manage requests, and organize your connections."
      />

      <Tabs
        items={tabItems}
        value={activeTab}
        onChange={handleTabChange}
      />
    </div>
  );
}
