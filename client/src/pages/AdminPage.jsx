import { useEffect, useState } from 'react';
import {
  Ban,
  Eye,
  Flag,
  History,
  KeyRound,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { AUDIT_ACTION_META } from '../api/admin';
import { OPPORTUNITY_STATUS_META, OPPORTUNITY_TYPE_LABELS } from '../api/opportunities';
import { AdminActionModal } from '../components/admin/AdminActionModal';
import { ReportDetailDrawer } from '../components/admin/ReportDetailDrawer';
import { UserDetailDrawer } from '../components/admin/UserDetailDrawer';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  SkeletonText,
  Tabs,
} from '../components/ui';
import { useAdminStore } from '../store/adminStore';
import { useToastStore } from '../store/toastStore';

const ROLE_OPTIONS = [
  { value: '', label: 'All roles' },
  { value: 'learner', label: 'Learner' },
  { value: 'mentor', label: 'Mentor' },
  { value: 'admin', label: 'Admin' },
];

const USER_STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'unverified', label: 'Unverified email' },
];

const REPORT_STATUS_OPTIONS = [
  { value: 'open', label: 'Open reports' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'all', label: 'All reports' },
];

const OPPORTUNITY_STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
  { value: 'filled', label: 'Filled' },
  { value: 'removed', label: 'Removed' },
  { value: 'draft', label: 'Draft' },
];

const AUDIT_ACTION_OPTIONS = [
  { value: '', label: 'All actions' },
  { value: 'user_suspended', label: 'User suspended' },
  { value: 'user_reactivated', label: 'User reactivated' },
  { value: 'user_sessions_revoked', label: 'Sessions revoked' },
  { value: 'mentor_disabled', label: 'Mentor intake disabled' },
  { value: 'opportunity_removed', label: 'Opportunity removed' },
  { value: 'opportunity_reports_dismissed', label: 'Reports dismissed' },
];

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

export default function AdminPage() {
  const addToast = useToastStore((s) => s.addToast);

  const overview = useAdminStore((s) => s.overview);
  const overviewStatus = useAdminStore((s) => s.overviewStatus);
  const fetchOverview = useAdminStore((s) => s.fetchOverview);

  const users = useAdminStore((s) => s.users);
  const usersPagination = useAdminStore((s) => s.usersPagination);
  const usersFilters = useAdminStore((s) => s.usersFilters);
  const usersStatus = useAdminStore((s) => s.usersStatus);
  const usersError = useAdminStore((s) => s.usersError);
  const fetchUsers = useAdminStore((s) => s.fetchUsers);

  const selectedUserDetail = useAdminStore((s) => s.selectedUserDetail);
  const selectedUserStatus = useAdminStore((s) => s.selectedUserStatus);
  const selectedUserError = useAdminStore((s) => s.selectedUserError);
  const fetchUserDetail = useAdminStore((s) => s.fetchUserDetail);
  const clearUserDetail = useAdminStore((s) => s.clearUserDetail);

  const reports = useAdminStore((s) => s.reports);
  const reportsPagination = useAdminStore((s) => s.reportsPagination);
  const reportsFilters = useAdminStore((s) => s.reportsFilters);
  const reportsStatus = useAdminStore((s) => s.reportsStatus);
  const reportsError = useAdminStore((s) => s.reportsError);
  const fetchReports = useAdminStore((s) => s.fetchReports);

  const selectedReportDetail = useAdminStore((s) => s.selectedReportDetail);
  const selectedReportStatus = useAdminStore((s) => s.selectedReportStatus);
  const selectedReportError = useAdminStore((s) => s.selectedReportError);
  const fetchReportDetail = useAdminStore((s) => s.fetchReportDetail);
  const clearReportDetail = useAdminStore((s) => s.clearReportDetail);

  const opportunities = useAdminStore((s) => s.opportunities);
  const opportunitiesPagination = useAdminStore(
    (s) => s.opportunitiesPagination,
  );
  const opportunitiesFilters = useAdminStore((s) => s.opportunitiesFilters);
  const opportunitiesStatus = useAdminStore((s) => s.opportunitiesStatus);
  const opportunitiesError = useAdminStore((s) => s.opportunitiesError);
  const fetchOpportunities = useAdminStore((s) => s.fetchOpportunities);

  const auditItems = useAdminStore((s) => s.auditItems);
  const auditPagination = useAdminStore((s) => s.auditPagination);
  const auditFilters = useAdminStore((s) => s.auditFilters);
  const auditStatus = useAdminStore((s) => s.auditStatus);
  const auditError = useAdminStore((s) => s.auditError);
  const fetchAuditLogs = useAdminStore((s) => s.fetchAuditLogs);

  const mutating = useAdminStore((s) => s.mutating);
  const runUserAction = useAdminStore((s) => s.runUserAction);
  const moderateOpportunity = useAdminStore((s) => s.moderateOpportunity);

  const [activeTab, setActiveTab] = useState('users');
  const [userSearchInput, setUserSearchInput] = useState(usersFilters.q || '');
  const [oppSearchInput, setOppSearchInput] = useState(
    opportunitiesFilters.q || '',
  );
  const [auditTargetInput, setAuditTargetInput] = useState(
    auditFilters.targetId || '',
  );
  const [inspectedUserId, setInspectedUserId] = useState(null);
  const [inspectedOppId, setInspectedOppId] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);

  useEffect(() => {
    fetchOverview();
    fetchUsers({ page: 1 });
    fetchReports({ page: 1 });
  }, [fetchOverview, fetchUsers, fetchReports]);

  useEffect(() => {
    if (activeTab === 'opportunities' && opportunitiesStatus === 'idle') {
      fetchOpportunities({ page: 1 });
    } else if (activeTab === 'audit' && auditStatus === 'idle') {
      fetchAuditLogs({ page: 1 });
    }
  }, [
    activeTab,
    opportunitiesStatus,
    auditStatus,
    fetchOpportunities,
    fetchAuditLogs,
  ]);

  const openUserInspector = (userId) => {
    setInspectedUserId(userId);
    fetchUserDetail(userId);
  };

  const openReportInspector = (oppId) => {
    setInspectedOppId(oppId);
    fetchReportDetail(oppId);
  };

  const handleConfirmPendingAction = async (reason) => {
    if (!pendingAction) return;
    if (pendingAction.kind === 'user') {
      await runUserAction(pendingAction.user.id, pendingAction.action, reason);
      addToast({
        variant: 'success',
        title: 'User action recorded',
        description: `${pendingAction.title} completed and logged.`,
      });
    } else if (pendingAction.kind === 'opportunity') {
      await moderateOpportunity(pendingAction.opportunity.id, {
        action: pendingAction.action,
        reason,
      });
      addToast({
        variant: 'success',
        title: 'Moderation recorded',
        description: `${pendingAction.title} completed and logged.`,
      });
    }
    if (activeTab === 'audit' || auditStatus !== 'idle') {
      fetchAuditLogs({ page: 1 });
    }
  };

  const getModalProps = () => {
    if (!pendingAction) return { title: '', description: '' };
    if (pendingAction.kind === 'user') {
      const targetName = pendingAction.user?.name || 'this user';
      const map = {
        suspend: {
          title: `Suspend ${targetName}`,
          description:
            'Disables login, revokes tokens, disconnects active sockets, closes open opportunities, cancels upcoming sessions, and sends a security notice.',
          confirmLabel: 'Suspend user',
          confirmVariant: 'danger',
        },
        reactivate: {
          title: `Reactivate ${targetName}`,
          description: 'Restores login access for this user account.',
          confirmLabel: 'Reactivate user',
          confirmVariant: 'primary',
        },
        'revoke-sessions': {
          title: `Revoke sessions for ${targetName}`,
          description:
            'Increments tokenVersion and disconnects active sockets immediately.',
          confirmLabel: 'Revoke sessions',
          confirmVariant: 'danger',
        },
        'disable-mentor': {
          title: `Disable mentee intake for ${targetName}`,
          description:
            'Sets acceptingMentees to false without changing the user role.',
          confirmLabel: 'Disable intake',
          confirmVariant: 'danger',
        },
      };
      return map[pendingAction.action] || {};
    }
    const oppTitle = pendingAction.opportunity?.title || 'this opportunity';
    if (pendingAction.action === 'remove') {
      return {
        title: `Remove "${oppTitle}"`,
        description:
          'Marks the opportunity as removed, marks open reports reviewed, and notifies active applicants.',
        confirmLabel: 'Remove opportunity',
        confirmVariant: 'danger',
      };
    }
    return {
      title: `Dismiss reports on "${oppTitle}"`,
      description:
        'Marks all open reports for this opportunity as reviewed while leaving the post untouched.',
      confirmLabel: 'Dismiss reports',
      confirmVariant: 'primary',
    };
  };

  const overviewCards = [
    { label: 'Total users', value: overview?.totalUsers },
    { label: 'Verified users', value: overview?.verifiedUsers },
    { label: 'Active mentors', value: overview?.mentorsCount },
    { label: 'Suspended users', value: overview?.suspendedUsers },
    { label: 'Open reports', value: overview?.openReports },
    { label: 'Open opportunities', value: overview?.openOpportunities },
  ];

  const usersPanel = (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchUsers({ q: userSearchInput, page: 1 });
        }}
        className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div className="sm:col-span-2">
          <Input
            label="Search users"
            placeholder="Filter by name or email..."
            leftIcon={<Search className="h-4 w-4" />}
            value={userSearchInput}
            onChange={(e) => setUserSearchInput(e.target.value)}
          />
        </div>
        <Select
          label="Role"
          options={ROLE_OPTIONS}
          value={usersFilters.role}
          onChange={(e) => fetchUsers({ role: e.target.value, page: 1 })}
        />
        <div className="flex items-end gap-2">
          <Select
            label="Status"
            options={USER_STATUS_OPTIONS}
            value={usersFilters.status}
            onChange={(e) => fetchUsers({ status: e.target.value, page: 1 })}
          />
          <Button type="submit" variant="secondary">
            Filter
          </Button>
        </div>
      </form>

      {usersStatus === 'loading' ? (
        <Card>
          <CardContent className="py-5">
            <SkeletonText lines={5} />
          </CardContent>
        </Card>
      ) : usersStatus === 'error' ? (
        <ErrorState
          title="Could not load users"
          description={usersError}
          onRetry={() => fetchUsers()}
        />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No matching users"
          description="Try clearing or adjusting your role, status, or search filters."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {users.map((u) => (
            <Card key={u.id}>
              <CardContent className="py-4 px-5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-foreground truncate">
                      {u.name}
                    </span>
                    <Badge variant="accent" className="capitalize">
                      {u.role}
                    </Badge>
                    <Badge variant={u.isActive ? 'success' : 'danger'}>
                      {u.isActive ? 'Active' : 'Suspended'}
                    </Badge>
                    {!u.emailVerified && (
                      <Badge variant="warning">Unverified</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted truncate mt-1">
                    {u.email} · Joined {formatDateTime(u.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => openUserInspector(u.id)}
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>Inspect</span>
                  </Button>
                  {u.role !== 'admin' && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setPendingAction({
                            kind: 'user',
                            action: 'revoke-sessions',
                            title: 'Session revocation',
                            user: u,
                          })
                        }
                      >
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                        <span>Revoke</span>
                      </Button>
                      {u.isActive ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            setPendingAction({
                              kind: 'user',
                              action: 'suspend',
                              title: 'User suspension',
                              user: u,
                            })
                          }
                        >
                          <Ban className="h-4 w-4" aria-hidden="true" />
                          <span>Suspend</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            setPendingAction({
                              kind: 'user',
                              action: 'reactivate',
                              title: 'Account reactivation',
                              user: u,
                            })
                          }
                        >
                          <span>Reactivate</span>
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          <Pagination
            page={usersPagination.page}
            totalPages={usersPagination.totalPages}
            onPageChange={(page) => fetchUsers({ page })}
          />
        </div>
      )}
    </div>
  );

  const reportsPanel = (
    <div className="flex flex-col gap-4">
      <div className="max-w-xs">
        <Select
          label="Report queue filter"
          options={REPORT_STATUS_OPTIONS}
          value={reportsFilters.status}
          onChange={(e) => fetchReports({ status: e.target.value, page: 1 })}
        />
      </div>

      {reportsStatus === 'loading' ? (
        <Card>
          <CardContent className="py-5">
            <SkeletonText lines={4} />
          </CardContent>
        </Card>
      ) : reportsStatus === 'error' ? (
        <ErrorState
          title="Could not load reports"
          description={reportsError}
          onRetry={() => fetchReports()}
        />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={<Flag className="h-6 w-6" />}
          title="No reports in this queue"
          description="Reported mentor opportunities appear here for moderation review."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {reports.map((row) => {
            const opp = row.opportunity;
            return (
              <Card key={row.opportunityId}>
                <CardContent className="py-4 px-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-foreground truncate">
                        {opp?.title || `Opportunity ${row.opportunityId}`}
                      </span>
                      <Badge
                        variant={row.status === 'open' ? 'warning' : 'neutral'}
                        className="capitalize"
                      >
                        {row.openReportCount} open / {row.reportCount} total
                      </Badge>
                      {opp && (
                        <Badge
                          variant={
                            OPPORTUNITY_STATUS_META[opp.status]?.variant ||
                            'neutral'
                          }
                        >
                          {OPPORTUNITY_STATUS_META[opp.status]?.label ||
                            opp.status}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted mt-1">
                      Poster: {opp?.poster?.name || 'Unknown'} · Reasons:{' '}
                      {(row.reasons || []).join(', ')} · Latest{' '}
                      {formatDateTime(row.latestReportAt)}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => openReportInspector(row.opportunityId)}
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>Inspect &amp; moderate</span>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
          <Pagination
            page={reportsPagination.page}
            totalPages={reportsPagination.totalPages}
            onPageChange={(page) => fetchReports({ page })}
          />
        </div>
      )}
    </div>
  );

  const opportunitiesPanel = (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchOpportunities({ q: oppSearchInput, page: 1 });
        }}
        className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
      >
        <div className="sm:col-span-2">
          <Input
            label="Search opportunities"
            placeholder="Filter by title or organization..."
            leftIcon={<Search className="h-4 w-4" />}
            value={oppSearchInput}
            onChange={(e) => setOppSearchInput(e.target.value)}
          />
        </div>
        <div className="flex items-end gap-2">
          <Select
            label="Status"
            options={OPPORTUNITY_STATUS_OPTIONS}
            value={opportunitiesFilters.status}
            onChange={(e) =>
              fetchOpportunities({ status: e.target.value, page: 1 })
            }
          />
          <Button type="submit" variant="secondary">
            Filter
          </Button>
        </div>
      </form>

      {opportunitiesStatus === 'loading' ? (
        <Card>
          <CardContent className="py-5">
            <SkeletonText lines={4} />
          </CardContent>
        </Card>
      ) : opportunitiesStatus === 'error' ? (
        <ErrorState
          title="Could not load opportunities"
          description={opportunitiesError}
          onRetry={() => fetchOpportunities()}
        />
      ) : opportunities.length === 0 ? (
        <EmptyState
          icon={<Flag className="h-6 w-6" />}
          title="No matching opportunities"
          description="Try changing the status filter or search query."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {opportunities.map((opp) => (
            <Card key={opp.id}>
              <CardContent className="py-4 px-5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-foreground truncate">
                      {opp.title}
                    </span>
                    <Badge
                      variant={
                        OPPORTUNITY_STATUS_META[opp.status]?.variant || 'neutral'
                      }
                    >
                      {OPPORTUNITY_STATUS_META[opp.status]?.label || opp.status}
                    </Badge>
                    <Badge variant="neutral">
                      {OPPORTUNITY_TYPE_LABELS[opp.type] || opp.type}
                    </Badge>
                    {opp.openReportCount > 0 && (
                      <Badge variant="warning">
                        {opp.openReportCount} open report
                        {opp.openReportCount === 1 ? '' : 's'}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted mt-1">
                    {opp.organization || 'Mentor post'} · By{' '}
                    {opp.poster?.name || 'Unknown'} · {opp.applicantCount}{' '}
                    applicants
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => openReportInspector(opp.id)}
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>Inspect</span>
                </Button>
              </CardContent>
            </Card>
          ))}
          <Pagination
            page={opportunitiesPagination.page}
            totalPages={opportunitiesPagination.totalPages}
            onPageChange={(page) => fetchOpportunities({ page })}
          />
        </div>
      )}
    </div>
  );

  const auditPanel = (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchAuditLogs({ targetId: auditTargetInput.trim(), page: 1 });
        }}
        className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
      >
        <Select
          label="Action type"
          options={AUDIT_ACTION_OPTIONS}
          value={auditFilters.action}
          onChange={(e) => fetchAuditLogs({ action: e.target.value, page: 1 })}
        />
        <Input
          label="Target ID (optional)"
          placeholder="24-char ObjectId..."
          value={auditTargetInput}
          onChange={(e) => setAuditTargetInput(e.target.value)}
        />
        <div className="flex items-end gap-2">
          <Button type="submit" variant="secondary">
            Apply filter
          </Button>
          {(auditFilters.action || auditFilters.targetId) && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setAuditTargetInput('');
                fetchAuditLogs({ action: '', targetId: '', page: 1 });
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </form>

      {auditStatus === 'loading' ? (
        <Card>
          <CardContent className="py-5">
            <SkeletonText lines={5} />
          </CardContent>
        </Card>
      ) : auditStatus === 'error' ? (
        <ErrorState
          title="Could not load audit log"
          description={auditError}
          onRetry={() => fetchAuditLogs()}
        />
      ) : auditItems.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title="No audit entries yet"
          description="Every admin moderation action is recorded here automatically."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {auditItems.map((entry) => {
            const meta = AUDIT_ACTION_META[entry.action] || {
              label: entry.action,
              variant: 'neutral',
            };
            return (
              <Card key={entry.id}>
                <CardContent className="py-4 px-5 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      <span className="text-sm font-medium text-foreground">
                        {entry.summary}
                      </span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-muted">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </div>
                  {entry.reasonText && (
                    <p className="text-xs text-foreground">
                      Reason: {entry.reasonText}
                    </p>
                  )}
                  <p className="text-xs text-muted">
                    Actor: {entry.actor?.name || 'Admin'} · Target:{' '}
                    <span className="font-mono">{entry.targetType}:{entry.targetId}</span>
                  </p>
                </CardContent>
              </Card>
            );
          })}
          <Pagination
            page={auditPagination.page}
            totalPages={auditPagination.totalPages}
            onPageChange={(page) => fetchAuditLogs({ page })}
          />
        </div>
      )}
    </div>
  );

  const modalProps = getModalProps();

  return (
    <div className="mx-auto max-w-6xl flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Admin console"
        description="Manage account access, review reported opportunities, and inspect the immutable moderation log."
      />

      <div className="rounded-lg border border-border bg-surface px-4 py-3 flex items-center gap-3 text-xs text-muted">
        <Shield className="h-4 w-4 text-accent-text shrink-0" aria-hidden="true" />
        <span>
          Every administrative action requires a written reason and is recorded in the append-only audit log for 365 days.
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {overviewCards.map((item) => (
          <Card key={item.label}>
            <CardContent className="py-3.5 px-4">
              <p className="text-xs text-muted truncate">{item.label}</p>
              {overviewStatus === 'loading' && !overview ? (
                <Skeleton className="h-7 w-12 mt-1" />
              ) : (
                <p className="font-mono tabular-nums text-xl font-semibold text-foreground mt-0.5">
                  {item.value ?? 0}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { value: 'users', label: 'Users', content: usersPanel },
          {
            value: 'reports',
            label: `Reports${overview?.openReports ? ` (${overview.openReports})` : ''}`,
            content: reportsPanel,
          },
          {
            value: 'opportunities',
            label: 'Opportunities',
            content: opportunitiesPanel,
          },
          { value: 'audit', label: 'Audit log', content: auditPanel },
        ]}
      />

      <UserDetailDrawer
        open={Boolean(inspectedUserId)}
        onClose={() => {
          setInspectedUserId(null);
          clearUserDetail();
        }}
        detail={selectedUserDetail}
        status={selectedUserStatus}
        error={selectedUserError}
        onRetry={() => inspectedUserId && fetchUserDetail(inspectedUserId)}
        mutating={mutating}
        onTriggerAction={(action, targetUser) =>
          setPendingAction({
            kind: 'user',
            action,
            title: action,
            user: targetUser,
          })
        }
      />

      <ReportDetailDrawer
        open={Boolean(inspectedOppId)}
        onClose={() => {
          setInspectedOppId(null);
          clearReportDetail();
        }}
        detail={selectedReportDetail}
        status={selectedReportStatus}
        error={selectedReportError}
        onRetry={() => inspectedOppId && fetchReportDetail(inspectedOppId)}
        mutating={mutating}
        onModerate={(action, opp) =>
          setPendingAction({
            kind: 'opportunity',
            action,
            title: action === 'remove' ? 'Opportunity removal' : 'Report dismissal',
            opportunity: opp,
          })
        }
      />

      <AdminActionModal
        open={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={handleConfirmPendingAction}
        loading={mutating}
        title={modalProps.title}
        description={modalProps.description}
        confirmLabel={modalProps.confirmLabel}
        confirmVariant={modalProps.confirmVariant}
      />
    </div>
  );
}
