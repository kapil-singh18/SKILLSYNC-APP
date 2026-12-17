import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Lock,
  Trash2,
  Users,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  OPPORTUNITY_APPLICATION_FINAL_STATUSES,
  OPPORTUNITY_APPLICATION_STATUS_META,
} from '../api/applications';
import {
  OPPORTUNITY_STATUS_META,
  OPPORTUNITY_TYPE_LABELS,
  OPPORTUNITY_WORK_MODE_LABELS,
} from '../api/opportunities';
import { OpportunityFormModal } from '../components/opportunities/OpportunityFormModal';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Drawer,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  SkeletonText,
  Textarea,
} from '../components/ui';
import { useOpportunityStore } from '../store/opportunityStore';
import { useToastStore } from '../store/toastStore';

const STATUS_FILTER_ORDER = [
  '',
  'submitted',
  'under_review',
  'shortlisted',
  'interview',
  'offered',
  'rejected',
  'withdrawn',
];

function isValidHttpsUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    return new URL(url.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

export default function ManageOpportunityPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const addToast = useToastStore((s) => s.addToast);

  const detail = useOpportunityStore((s) => s.detail);
  const detailStatus = useOpportunityStore((s) => s.detailStatus);
  const detailError = useOpportunityStore((s) => s.detailError);

  const applicants = useOpportunityStore((s) => s.applicants);
  const applicantsPagination = useOpportunityStore(
    (s) => s.applicantsPagination,
  );
  const applicantsStatus = useOpportunityStore((s) => s.applicantsStatus);
  const applicantsError = useOpportunityStore((s) => s.applicantsError);

  const fetchOpportunityDetail = useOpportunityStore(
    (s) => s.fetchOpportunityDetail,
  );
  const fetchApplicants = useOpportunityStore((s) => s.fetchApplicants);
  const updateOpportunity = useOpportunityStore((s) => s.updateOpportunity);
  const updateOpportunityStatus = useOpportunityStore(
    (s) => s.updateOpportunityStatus,
  );
  const updateApplicantStatus = useOpportunityStore(
    (s) => s.updateApplicantStatus,
  );
  const savePosterNotes = useOpportunityStore((s) => s.savePosterNotes);
  const fetchApplicantResumeUrl = useOpportunityStore(
    (s) => s.fetchApplicantResumeUrl,
  );

  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [editOpen, setEditOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const [selectedAppId, setSelectedAppId] = useState(null);
  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const [resumeLinkState, setResumeLinkState] = useState({
    loading: false,
    url: '',
    originalName: '',
    error: '',
  });

  useEffect(() => {
    if (!id) return;
    fetchOpportunityDetail(id).catch(() => {});
  }, [id, fetchOpportunityDetail]);

  useEffect(() => {
    if (!id || !detail?.isOwner) return;
    fetchApplicants(id, { status: statusFilter, page }).catch(() => {});
  }, [id, detail?.isOwner, statusFilter, page, fetchApplicants]);

  const activeApplicant =
    applicants.find((a) => a.id === selectedAppId) || null;

  const openApplicantDrawer = (app) => {
    setSelectedAppId(app.id);
    setNextStatus(app.allowedNextStatuses?.[0] || '');
    setStatusNote('');
    setNotesDraft(app.posterNotes || '');
    setResumeLinkState({ loading: false, url: '', originalName: '', error: '' });
  };

  const handleConfirmOpportunityStatus = async () => {
    if (!confirmAction || !detail) return;
    setStatusBusy(true);
    try {
      await updateOpportunityStatus(detail.id, confirmAction);
      addToast({
        variant: 'success',
        title:
          confirmAction === 'removed'
            ? 'Opportunity removed'
            : `Opportunity marked as ${confirmAction}`,
      });
      setConfirmAction(null);
      if (confirmAction === 'removed') {
        navigate('/opportunities?tab=mine', { replace: true });
      }
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not update status',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setStatusBusy(false);
    }
  };

  const handlePublishDraft = async () => {
    if (!detail) return;
    setStatusBusy(true);
    try {
      await updateOpportunityStatus(detail.id, 'open');
      addToast({ variant: 'success', title: 'Opportunity published' });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not publish opportunity',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setStatusBusy(false);
    }
  };

  const handleUpdateApplicantStatus = async (e) => {
    e.preventDefault();
    if (!activeApplicant || !nextStatus) return;
    setUpdatingStatus(true);
    try {
      const payload = { status: nextStatus };
      if (statusNote.trim()) {
        payload.note = statusNote.trim();
      }
      const res = await updateApplicantStatus(activeApplicant.id, payload);
      const updated = res.application;
      setNextStatus(updated?.allowedNextStatuses?.[0] || '');
      setStatusNote('');
      if (updated && (updated.status === 'rejected' || updated.status === 'withdrawn')) {
        setResumeLinkState({ loading: false, url: '', originalName: '', error: '' });
      }
      addToast({
        variant: 'success',
        title: 'Applicant status updated',
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not update status',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!activeApplicant) return;
    setSavingNotes(true);
    try {
      await savePosterNotes(activeApplicant.id, notesDraft);
      addToast({ variant: 'success', title: 'Private notes saved' });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not save notes',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleGenerateResumeLink = async () => {
    if (!activeApplicant) return;
    setResumeLinkState({ loading: true, url: '', originalName: '', error: '' });
    try {
      const data = await fetchApplicantResumeUrl(activeApplicant.id);
      setResumeLinkState({
        loading: false,
        url: data.url,
        originalName: data.originalName || 'resume',
        error: '',
      });
    } catch (err) {
      setResumeLinkState({
        loading: false,
        url: '',
        originalName: '',
        error: err?.message || 'Could not generate download link.',
      });
    }
  };

  if (detailStatus === 'loading' && !detail) {
    return (
      <div className="mx-auto max-w-5xl flex flex-col gap-6">
        <Skeleton className="h-8 w-64" />
        <Card>
          <CardContent className="py-6">
            <SkeletonText lines={4} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (detailStatus === 'error' || !detail || !detail.isOwner) {
    return (
      <div className="mx-auto max-w-5xl flex flex-col gap-6">
        <Link
          to="/opportunities"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground self-start"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to opportunities</span>
        </Link>
        <ErrorState
          title="Cannot manage opportunity"
          description={
            detailError ||
            'Only the mentor who posted this opportunity can manage applicants.'
          }
          onRetry={() => fetchOpportunityDetail(id).catch(() => {})}
        />
      </div>
    );
  }

  const oppStatusMeta =
    OPPORTUNITY_STATUS_META[detail.status] || OPPORTUNITY_STATUS_META.open;
  const counts = detail.statusCounts || {};
  const canEdit = detail.status === 'draft' || detail.status === 'open';

  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/opportunities?tab=mine"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to My posts</span>
        </Link>

        <Link
          to={`/opportunities/${detail.id}`}
          className="text-sm font-medium text-accent-text hover:underline"
        >
          View public listing
        </Link>
      </div>

      <PageHeader
        eyebrow="Manage opportunity"
        title={detail.title}
        description={[
          detail.organization || 'Mentor opportunity',
          OPPORTUNITY_TYPE_LABELS[detail.type] || detail.type,
          OPPORTUNITY_WORK_MODE_LABELS[detail.workMode] || detail.workMode,
        ]
          .filter(Boolean)
          .join(' · ')}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={oppStatusMeta.variant}>{oppStatusMeta.label}</Badge>
            {canEdit && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setEditOpen(true)}
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                <span>Edit</span>
              </Button>
            )}
            {detail.status === 'draft' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={statusBusy}
                onClick={handlePublishDraft}
              >
                Publish
              </Button>
            )}
            {detail.status === 'open' && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmAction('filled')}
                >
                  Mark filled
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmAction('closed')}
                >
                  Close
                </Button>
              </>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmAction('removed')}
            >
              <Trash2 className="h-4 w-4 text-danger-text" aria-hidden="true" />
              <span className="text-danger-text">Remove</span>
            </Button>
          </div>
        }
      />

      {/* Status filter strip */}
      <div className="rounded-lg border border-border bg-surface p-3 flex flex-wrap items-center gap-2">
        {STATUS_FILTER_ORDER.map((statusKey) => {
          const isAll = statusKey === '';
          const countVal = isAll ? counts.total ?? 0 : counts[statusKey] ?? 0;
          const label = isAll
            ? 'All'
            : OPPORTUNITY_APPLICATION_STATUS_META[statusKey]?.label ||
              statusKey;
          const active = statusFilter === statusKey;
          return (
            <Button
              key={statusKey || 'all'}
              type="button"
              variant={active ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                setStatusFilter(statusKey);
                setPage(1);
              }}
            >
              <span>{label}</span>
              <span className="font-mono tabular-nums text-xs opacity-80">
                {countVal}
              </span>
            </Button>
          );
        })}
      </div>

      {/* Applicants list */}
      {applicantsStatus === 'loading' && applicants.length === 0 ? (
        <Card>
          <CardContent className="py-6">
            <SkeletonText lines={4} />
          </CardContent>
        </Card>
      ) : applicantsStatus === 'error' ? (
        <ErrorState
          title="Could not load applicants"
          description={applicantsError || 'Please try again.'}
          onRetry={() =>
            fetchApplicants(detail.id, { status: statusFilter, page }).catch(
              () => {},
            )
          }
        />
      ) : applicants.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={
            statusFilter
              ? 'No applicants in this stage'
              : 'No applicants yet'
          }
          description={
            statusFilter
              ? 'Select another stage filter above to inspect other applicants.'
              : 'When learners apply to this opportunity, their profile snapshots and optional resumes will appear here.'
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {applicants.map((app) => {
            const meta =
              OPPORTUNITY_APPLICATION_STATUS_META[app.status] ||
              OPPORTUNITY_APPLICATION_STATUS_META.submitted;
            const snap = app.profileSnapshot || {};
            const skills = Array.isArray(snap.skills) ? snap.skills : [];

            return (
              <Card key={app.id}>
                <CardContent className="py-4 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-semibold text-foreground">
                        {snap.name || 'Applicant'}
                      </span>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {app.hasResume && (
                        <Badge variant="neutral">
                          <FileText className="h-3 w-3" aria-hidden="true" />
                          <span>Resume attached</span>
                        </Badge>
                      )}
                    </div>
                    {snap.headline && (
                      <p className="text-xs text-muted truncate">
                        {snap.headline}
                      </p>
                    )}
                    {skills.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {skills.slice(0, 5).map((s) => (
                          <Badge
                            key={s.key || s.name}
                            variant={s.verified ? 'success' : 'neutral'}
                          >
                            {s.verified && (
                              <CheckCircle2
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            )}
                            <span>{s.name}</span>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono tabular-nums text-muted">
                      {new Intl.DateTimeFormat(undefined, {
                        month: 'short',
                        day: 'numeric',
                      }).format(new Date(app.appliedAt || app.createdAt))}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openApplicantDrawer(app)}
                    >
                      Review
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          <Pagination
            page={applicantsPagination.page}
            totalPages={applicantsPagination.totalPages}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </div>
      )}

      {/* Edit opportunity modal */}
      <OpportunityFormModal
        open={editOpen}
        mode="edit"
        initialData={detail}
        onClose={() => setEditOpen(false)}
        onSubmit={async (payload) => {
          await updateOpportunity(detail.id, payload);
          setEditOpen(false);
          addToast({ variant: 'success', title: 'Opportunity updated' });
        }}
      />

      {/* Status confirmation modal */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={statusBusy ? undefined : () => setConfirmAction(null)}
        size="sm"
        title={
          confirmAction === 'removed'
            ? 'Remove this opportunity?'
            : confirmAction === 'filled'
              ? 'Mark opportunity as filled?'
              : 'Close this opportunity?'
        }
        description={
          confirmAction === 'removed'
            ? 'Active applicants will be notified that the opportunity was closed, and this listing will be hidden.'
            : confirmAction === 'filled'
              ? 'No new applications will be accepted once marked filled.'
              : 'Active applicants will be notified that this opportunity is no longer accepting applications.'
        }
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="ghost"
              disabled={statusBusy}
              onClick={() => setConfirmAction(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={confirmAction === 'removed' ? 'danger' : 'primary'}
              loading={statusBusy}
              onClick={handleConfirmOpportunityStatus}
            >
              Confirm
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted">
          You can review existing applicants in your management view afterwards (unless removed).
        </p>
      </Modal>

      {/* Applicant Review Drawer */}
      <Drawer
        open={Boolean(activeApplicant)}
        onClose={() => setSelectedAppId(null)}
        side="right"
        title={activeApplicant?.profileSnapshot?.name || 'Applicant review'}
        className="!w-full sm:!w-[520px] !max-w-[95vw]"
      >
        {activeApplicant && (
          <div className="p-6 flex flex-col gap-6">
            {/* Status & snapshot */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  variant={
                    OPPORTUNITY_APPLICATION_STATUS_META[activeApplicant.status]
                      ?.variant || 'neutral'
                  }
                >
                  {OPPORTUNITY_APPLICATION_STATUS_META[activeApplicant.status]
                    ?.label || activeApplicant.status}
                </Badge>
                <span className="text-xs font-mono tabular-nums text-muted">
                  Applied{' '}
                  {new Intl.DateTimeFormat(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  }).format(
                    new Date(
                      activeApplicant.appliedAt || activeApplicant.createdAt,
                    ),
                  )}
                </span>
              </div>

              {activeApplicant.profileSnapshot?.headline && (
                <p className="text-sm text-foreground">
                  {activeApplicant.profileSnapshot.headline}
                </p>
              )}

              {(activeApplicant.profileSnapshot?.education?.institution ||
                activeApplicant.profileSnapshot?.education?.fieldOfStudy) && (
                <p className="text-xs text-muted">
                  Education:{' '}
                  {[
                    activeApplicant.profileSnapshot.education.institution,
                    activeApplicant.profileSnapshot.education.fieldOfStudy,
                    activeApplicant.profileSnapshot.education.graduationYear,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}

              {Array.isArray(activeApplicant.profileSnapshot?.skills) &&
                activeApplicant.profileSnapshot.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeApplicant.profileSnapshot.skills.map((s) => (
                      <Badge
                        key={s.key || s.name}
                        variant={s.verified ? 'success' : 'neutral'}
                      >
                        {s.verified && (
                          <CheckCircle2
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                        )}
                        <span>{s.name}</span>
                      </Badge>
                    ))}
                  </div>
                )}

              {activeApplicant.profileSnapshot?.links && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {['github', 'linkedin', 'portfolio'].map((k) => {
                    const href = activeApplicant.profileSnapshot.links[k];
                    if (!isValidHttpsUrl(href)) return null;
                    return (
                      <a
                        key={k}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline capitalize"
                      >
                        <span>{k}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              )}
            </div>

            {activeApplicant.coverNote && (
              <section className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-1.5">
                <h3 className="text-xs font-semibold text-foreground uppercase tracking-wide">
                  Cover note
                </h3>
                <p className="text-sm text-foreground/90 whitespace-pre-line break-words leading-relaxed">
                  {activeApplicant.coverNote}
                </p>
              </section>
            )}

            {/* Resume access */}
            {activeApplicant.hasResume && (
              <section className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-2.5">
                <h3 className="text-xs font-semibold text-foreground uppercase tracking-wide">
                  Attached resume
                </h3>
                {!activeApplicant.canDownloadResume ? (
                  <p className="text-xs text-muted flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Resume access is automatically revoked for withdrawn or rejected applications.
                    </span>
                  </p>
                ) : resumeLinkState.url ? (
                  <div className="flex flex-col gap-2">
                    <a
                      href={resumeLinkState.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 rounded-md text-xs font-medium bg-accent text-accent-foreground hover:bg-accent-hover transition-colors self-start"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download {resumeLinkState.originalName}</span>
                    </a>
                    <span className="text-xs text-muted">
                      Signed download link expires in 5 minutes. Access is audit logged.
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {resumeLinkState.error && (
                      <p className="text-xs text-danger-text flex items-center gap-1">
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{resumeLinkState.error}</span>
                      </p>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={resumeLinkState.loading}
                      onClick={handleGenerateResumeLink}
                      className="self-start"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Generate 5-minute resume link</span>
                    </Button>
                  </div>
                )}
              </section>
            )}

            {/* Status update form */}
            <section className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-3">
              <h3 className="text-xs font-semibold text-foreground uppercase tracking-wide">
                Update application stage
              </h3>

              {OPPORTUNITY_APPLICATION_FINAL_STATUSES.includes(
                activeApplicant.status,
              ) || activeApplicant.allowedNextStatuses.length === 0 ? (
                <p className="text-xs text-muted">
                  This application is in a final stage ({OPPORTUNITY_APPLICATION_STATUS_META[activeApplicant.status]?.label || activeApplicant.status}) and cannot move further.
                </p>
              ) : (
                <form
                  onSubmit={handleUpdateApplicantStatus}
                  className="flex flex-col gap-3"
                >
                  <Select
                    label="Move forward to"
                    value={nextStatus}
                    options={activeApplicant.allowedNextStatuses.map((s) => ({
                      value: s,
                      label:
                        OPPORTUNITY_APPLICATION_STATUS_META[s]?.label || s,
                    }))}
                    onChange={(e) => setNextStatus(e.target.value)}
                  />
                  <Textarea
                    label="Update private reviewer note (optional)"
                    rows={2}
                    maxLength={1000}
                    value={statusNote}
                    placeholder="Internal note for your review..."
                    onChange={(e) => setStatusNote(e.target.value)}
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={updatingStatus}
                    className="self-end"
                  >
                    Update status
                  </Button>
                </form>
              )}
            </section>

            {/* Private poster notes */}
            <section className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-foreground uppercase tracking-wide">
                  Private poster notes
                </h3>
                <span className="text-xs text-muted">Never shared</span>
              </div>
              <Textarea
                rows={3}
                maxLength={1000}
                value={notesDraft}
                placeholder="Keep private evaluation notes about this applicant..."
                onChange={(e) => setNotesDraft(e.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={savingNotes}
                onClick={handleSaveNotes}
                className="self-end"
              >
                Save notes
              </Button>
            </section>
          </div>
        )}
      </Drawer>
    </div>
  );
}
