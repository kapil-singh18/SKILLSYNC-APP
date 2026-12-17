import { useEffect, useState } from 'react';
import {
  Briefcase,
  ClipboardList,
  FileText,
  Plus,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  OPPORTUNITY_APPLICATION_FINAL_STATUSES,
  OPPORTUNITY_APPLICATION_STATUS_META,
} from '../api/applications';
import {
  OPPORTUNITY_TYPE_LABELS,
  OPPORTUNITY_WORK_MODE_LABELS,
} from '../api/opportunities';
import { TrackerBoard } from '../components/applications/TrackerBoard';
import { TrackerModal } from '../components/applications/TrackerModal';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  Skeleton,
  SkeletonText,
  Tabs,
} from '../components/ui';
import { useApplicationStore } from '../store/applicationStore';
import { useToastStore } from '../store/toastStore';

export default function ApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const addToast = useToastStore((s) => s.addToast);

  const rawTab = searchParams.get('tab');
  const activeTab = rawTab === 'opportunities' ? 'opportunities' : 'tracker';

  const trackedItems = useApplicationStore((s) => s.trackedItems);
  const trackedStatus = useApplicationStore((s) => s.trackedStatus);
  const trackedError = useApplicationStore((s) => s.trackedError);

  const opportunityApps = useApplicationStore((s) => s.opportunityApps);
  const opportunityStatus = useApplicationStore((s) => s.opportunityStatus);
  const opportunityError = useApplicationStore((s) => s.opportunityError);

  const fetchTracked = useApplicationStore((s) => s.fetchTracked);
  const fetchOpportunityApps = useApplicationStore(
    (s) => s.fetchOpportunityApps,
  );
  const createTracked = useApplicationStore((s) => s.createTracked);
  const updateTracked = useApplicationStore((s) => s.updateTracked);
  const deleteTracked = useApplicationStore((s) => s.deleteTracked);
  const withdrawOpportunityApp = useApplicationStore(
    (s) => s.withdrawOpportunityApp,
  );

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingTracked, setEditingTracked] = useState(null);
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [withdrawing, setWithdrawing] = useState(false);

  useEffect(() => {
    if (activeTab === 'tracker') {
      fetchTracked().catch(() => {});
    } else {
      fetchOpportunityApps().catch(() => {});
    }
  }, [activeTab, fetchTracked, fetchOpportunityApps]);

  const handleTabChange = (nextTab) => {
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const handleMoveStatus = async (id, nextStatus) => {
    try {
      await updateTracked(id, { status: nextStatus });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not move application',
        description: err?.message || 'Reverted to previous column.',
      });
    }
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget) return;
    setWithdrawing(true);
    try {
      await withdrawOpportunityApp(withdrawTarget.id);
      addToast({
        variant: 'info',
        title: 'Application withdrawn',
      });
      setWithdrawTarget(null);
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not withdraw application',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setWithdrawing(false);
    }
  };

  const renderTrackerTab = () => {
    if (trackedStatus === 'loading' && trackedItems.length === 0) {
      return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <Card key={i}>
              <CardContent className="py-5 flex flex-col gap-3">
                <Skeleton className="h-5 w-2/3" />
                <SkeletonText lines={2} />
              </CardContent>
            </Card>
          ))}
        </div>
      );
    }

    if (trackedStatus === 'error' && trackedItems.length === 0) {
      return (
        <ErrorState
          title="Could not load application tracker"
          description={trackedError || 'Please try again.'}
          onRetry={() => fetchTracked().catch(() => {})}
        />
      );
    }

    if (trackedItems.length === 0) {
      return (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title="Your application tracker is empty"
          description="Track jobs from Adzuna or add external opportunities manually to organize your pipeline from Saved through Offer."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setAddModalOpen(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add application</span>
              </Button>
              <Link to="/jobs">
                <Button type="button" variant="secondary" size="sm">
                  Browse Jobs
                </Button>
              </Link>
            </div>
          }
        />
      );
    }

    return (
      <TrackerBoard
        items={trackedItems}
        onSelect={(item) => setEditingTracked(item)}
        onMoveStatus={handleMoveStatus}
      />
    );
  };

  const renderOpportunitiesTab = () => {
    if (opportunityStatus === 'loading' && opportunityApps.length === 0) {
      return (
        <Card>
          <CardContent className="py-5">
            <SkeletonText lines={4} />
          </CardContent>
        </Card>
      );
    }

    if (opportunityStatus === 'error' && opportunityApps.length === 0) {
      return (
        <ErrorState
          title="Could not load your applications"
          description={opportunityError || 'Please try again.'}
          onRetry={() => fetchOpportunityApps().catch(() => {})}
        />
      );
    }

    if (opportunityApps.length === 0) {
      return (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="No opportunity applications yet"
          description="Apply to internships, projects, and part-time roles posted by verified mentors on SkillSync."
          action={
            <Link to="/opportunities">
              <Button type="button" variant="primary" size="sm">
                Explore opportunities
              </Button>
            </Link>
          }
        />
      );
    }

    return (
      <div className="flex flex-col gap-4">
        {opportunityApps.map((app) => {
          const opp = app.opportunity;
          const meta =
            OPPORTUNITY_APPLICATION_STATUS_META[app.status] ||
            OPPORTUNITY_APPLICATION_STATUS_META.submitted;
          const canWithdraw = !OPPORTUNITY_APPLICATION_FINAL_STATUSES.includes(
            app.status,
          );

          return (
            <Card key={app.id}>
              <CardContent className="py-5 px-6 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {opp ? (
                        <Link
                          to={`/opportunities/${opp.id}`}
                          className="font-display text-base font-semibold text-foreground hover:text-accent-text"
                        >
                          {opp.title}
                        </Link>
                      ) : (
                        <span className="font-display text-base font-semibold text-foreground">
                          Opportunity unavailable
                        </span>
                      )}
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {opp?.version > 1 && (
                        <Badge variant="accent">Updated</Badge>
                      )}
                    </div>

                    {opp && (
                      <p className="text-xs text-muted">
                        {[
                          opp.organization || opp.poster?.name || 'Mentor post',
                          OPPORTUNITY_TYPE_LABELS[opp.type] || opp.type,
                          OPPORTUNITY_WORK_MODE_LABELS[opp.workMode] ||
                            opp.workMode,
                          opp.location,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {opp && (
                      <Link to={`/opportunities/${opp.id}`}>
                        <Button type="button" variant="secondary" size="sm">
                          View post
                        </Button>
                      </Link>
                    )}
                    {canWithdraw && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setWithdrawTarget(app)}
                      >
                        Withdraw
                      </Button>
                    )}
                  </div>
                </div>

                {(app.hasResume || app.coverNote) && (
                  <div className="rounded-md border border-border-subtle bg-surface-raised p-3 flex flex-col gap-1.5 text-xs">
                    {app.hasResume && (
                      <span className="inline-flex items-center gap-1.5 text-foreground font-medium">
                        <FileText className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                        <span>Resume attached: {app.resumeLabel}</span>
                      </span>
                    )}
                    {app.coverNote && (
                      <p className="text-muted whitespace-pre-line line-clamp-3">
                        {app.coverNote}
                      </p>
                    )}
                  </div>
                )}

                {Array.isArray(app.statusHistory) &&
                  app.statusHistory.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted">
                      <span className="font-medium text-foreground">
                        Timeline:
                      </span>
                      {app.statusHistory.map((h, idx) => {
                        const hMeta =
                          OPPORTUNITY_APPLICATION_STATUS_META[h.status];
                        return (
                          <span
                            key={`${h.status}-${idx}`}
                            className="inline-flex items-center gap-1"
                          >
                            {idx > 0 && <span aria-hidden="true">→</span>}
                            <span>
                              {hMeta?.label || h.status} (
                              <span className="font-mono tabular-nums">
                                {new Intl.DateTimeFormat(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                }).format(new Date(h.at))}
                              </span>
                              )
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl flex flex-col gap-6 pb-12">
      <PageHeader
        eyebrow="Pipeline"
        title="Applications"
        description="Track external job applications on your Kanban board and follow progress on mentor opportunities."
        action={
          activeTab === 'tracker' ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setAddModalOpen(true)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add application</span>
            </Button>
          ) : null
        }
      />

      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        items={[
          {
            value: 'tracker',
            label:
              trackedItems.length > 0
                ? `Tracker (${trackedItems.length})`
                : 'Tracker',
            content: renderTrackerTab(),
          },
          {
            value: 'opportunities',
            label:
              opportunityApps.length > 0
                ? `My applications (${opportunityApps.length})`
                : 'My applications',
            content: renderOpportunitiesTab(),
          },
        ]}
      />

      <TrackerModal
        open={addModalOpen}
        mode="add"
        onClose={() => setAddModalOpen(false)}
        onCreate={async (payload) => {
          await createTracked(payload);
          addToast({ variant: 'success', title: 'Added to tracker' });
        }}
      />

      <TrackerModal
        open={Boolean(editingTracked)}
        mode="edit"
        item={editingTracked}
        onClose={() => setEditingTracked(null)}
        onUpdate={async (id, payload) => {
          await updateTracked(id, payload);
          addToast({ variant: 'success', title: 'Application updated' });
        }}
        onDelete={async (id) => {
          await deleteTracked(id);
          addToast({ variant: 'info', title: 'Removed from tracker' });
        }}
      />

      <Modal
        open={Boolean(withdrawTarget)}
        onClose={withdrawing ? undefined : () => setWithdrawTarget(null)}
        size="sm"
        title="Withdraw application?"
        description="The mentor will no longer be able to review or download your attached resume."
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="ghost"
              disabled={withdrawing}
              onClick={() => setWithdrawTarget(null)}
            >
              Keep application
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={withdrawing}
              onClick={handleConfirmWithdraw}
            >
              Withdraw application
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted">
          You can re-apply later only if the opportunity is still open and before its deadline.
        </p>
      </Modal>
    </div>
  );
}
