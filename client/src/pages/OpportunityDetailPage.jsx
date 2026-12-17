import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  MapPin,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { OPPORTUNITY_APPLICATION_STATUS_META } from '../api/applications';
import {
  OPPORTUNITY_EXPERIENCE_LABELS,
  OPPORTUNITY_STATUS_META,
  OPPORTUNITY_TYPE_LABELS,
  OPPORTUNITY_WORK_MODE_LABELS,
  formatOpportunityStipend,
  getDeadlineInfo,
} from '../api/opportunities';
import { FitRing } from '../components/jobs/FitRing';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  SkeletonText,
  Textarea,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useOpportunityStore } from '../store/opportunityStore';
import { useProfileStore } from '../store/profileStore';
import { useResumeStore } from '../store/resumeStore';
import { useToastStore } from '../store/toastStore';

const REPORT_REASON_OPTIONS = [
  { value: 'spam', label: 'Spam or duplicate listing' },
  { value: 'misleading', label: 'Misleading details or compensation' },
  { value: 'inappropriate', label: 'Inappropriate or unsafe content' },
  { value: 'other', label: 'Other policy concern' },
];

export default function OpportunityDetailPage() {
  const { id } = useParams();
  const user = useAuthStore((s) => s.user);
  const isMentor = user?.role === 'mentor';
  const addToast = useToastStore((s) => s.addToast);

  const profile = useProfileStore((s) => s.profile);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  const resumes = useResumeStore((s) => s.resumes);
  const fetchResumes = useResumeStore((s) => s.fetchAll);

  const detail = useOpportunityStore((s) => s.detail);
  const detailStatus = useOpportunityStore((s) => s.detailStatus);
  const detailError = useOpportunityStore((s) => s.detailError);
  const fetchOpportunityDetail = useOpportunityStore(
    (s) => s.fetchOpportunityDetail,
  );
  const applyToOpportunity = useOpportunityStore((s) => s.applyToOpportunity);
  const reportOpportunity = useOpportunityStore((s) => s.reportOpportunity);

  const [applyOpen, setApplyOpen] = useState(false);
  const [coverNote, setCoverNote] = useState('');
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [applyError, setApplyError] = useState('');
  const [applying, setApplying] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('misleading');
  const [reportDetails, setReportDetails] = useState('');
  const [reportError, setReportError] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    fetchProfile().catch(() => {});
    if (id) {
      fetchOpportunityDetail(id).catch(() => {});
    }
  }, [id, fetchProfile, fetchOpportunityDetail]);

  const viewerSkillKeys = useMemo(() => {
    const skills = profile?.skills || [];
    return new Set(
      skills.map((s) => (s.key || s.name || '').toLowerCase()).filter(Boolean),
    );
  }, [profile?.skills]);

  const openApplyModal = () => {
    setApplyError('');
    setCoverNote('');
    setSelectedResumeId('');
    fetchResumes().catch(() => {});
    setApplyOpen(true);
  };

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    setApplying(true);
    setApplyError('');
    try {
      await applyToOpportunity(detail.id, {
        coverNote: coverNote.trim(),
        resumeId: selectedResumeId || null,
      });
      setApplyOpen(false);
      addToast({
        variant: 'success',
        title: 'Application submitted',
        description: 'Track progress in Applications → My applications.',
      });
    } catch (err) {
      setApplyError(err?.message || 'Could not submit application.');
    } finally {
      setApplying(false);
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    setReporting(true);
    setReportError('');
    try {
      await reportOpportunity(detail.id, {
        reason: reportReason,
        details: reportDetails.trim(),
      });
      setReportOpen(false);
      setReportDetails('');
      addToast({
        variant: 'info',
        title: 'Report submitted',
        description: 'Thank you for helping keep SkillSync safe.',
      });
    } catch (err) {
      setReportError(err?.message || 'Could not submit report.');
    } finally {
      setReporting(false);
    }
  };

  if (detailStatus === 'loading' && !detail) {
    return (
      <div className="mx-auto max-w-4xl flex flex-col gap-6">
        <Skeleton className="h-8 w-64" />
        <Card>
          <CardContent className="py-6 flex flex-col gap-4">
            <SkeletonText lines={5} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (detailStatus === 'error' || !detail) {
    return (
      <div className="mx-auto max-w-4xl flex flex-col gap-6">
        <Link
          to="/opportunities"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground self-start"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to opportunities</span>
        </Link>
        <ErrorState
          title="Opportunity unavailable"
          description={detailError || 'This opportunity could not be found.'}
          onRetry={() => fetchOpportunityDetail(id).catch(() => {})}
        />
      </div>
    );
  }

  const stipend = formatOpportunityStipend(detail);
  const deadline = getDeadlineInfo(detail.applyDeadline);
  const statusMeta =
    OPPORTUNITY_STATUS_META[detail.status] || OPPORTUNITY_STATUS_META.open;
  const appStatusMeta = detail.myApplicationStatus
    ? OPPORTUNITY_APPLICATION_STATUS_META[detail.myApplicationStatus]
    : null;
  const canApply =
    !detail.isOwner &&
    !isMentor &&
    detail.status === 'open' &&
    !deadline.expired &&
    !detail.hasApplied;

  const resumeOptions = [
    { value: '', label: 'No resume' },
    ...resumes.map((r) => ({
      value: r.id,
      label: r.isPrimary ? `${r.label} (Primary)` : r.label,
    })),
  ];

  const profileSkills = Array.isArray(profile?.skills) ? profile.skills : [];
  const profileEdu = profile?.education || {};
  const profileLinks = profile?.links || {};

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-6 pb-12">
      <Link
        to="/opportunities"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground self-start"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to opportunities</span>
      </Link>

      <PageHeader
        eyebrow={detail.organization || 'Mentor opportunity'}
        title={detail.title}
        description={[
          OPPORTUNITY_TYPE_LABELS[detail.type] || detail.type,
          OPPORTUNITY_WORK_MODE_LABELS[detail.workMode] || detail.workMode,
          detail.location,
        ]
          .filter(Boolean)
          .join(' · ')}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {detail.isOwner ? (
              <Link to={`/opportunities/manage/${detail.id}`}>
                <Button type="button" variant="primary" size="sm">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  <span>Manage applicants</span>
                </Button>
              </Link>
            ) : detail.hasApplied ? (
              <Link to="/applications?tab=opportunities">
                <Button type="button" variant="secondary" size="sm">
                  <CheckCircle2
                    className="h-4 w-4 text-success-foreground"
                    aria-hidden="true"
                  />
                  <span>
                    Applied{appStatusMeta ? ` (${appStatusMeta.label})` : ''}
                  </span>
                </Button>
              </Link>
            ) : canApply ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openApplyModal}
              >
                Apply now
              </Button>
            ) : null}

            {!detail.isOwner && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={detail.hasReported}
                onClick={() => {
                  setReportError('');
                  setReportOpen(true);
                }}
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                <span>{detail.hasReported ? 'Reported' : 'Report'}</span>
              </Button>
            )}
          </div>
        }
      />

      {!detail.isOwner && isMentor && (
        <div className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-muted flex items-center justify-between gap-3">
          <span>
            You can&apos;t apply to opportunities as a mentor. You can still browse listings or track external jobs in your Application Tracker.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle>Role details</CardTitle>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  {detail.version > 1 && <Badge variant="accent">Updated</Badge>}
                  {deadline.closesSoon && (
                    <Badge variant="warning">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>Closes soon</span>
                    </Badge>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="pb-6 flex flex-col gap-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-md border border-border-subtle bg-surface-raised p-3">
                  <p className="text-xs text-muted">Experience</p>
                  <p className="text-sm font-medium text-foreground mt-0.5">
                    {OPPORTUNITY_EXPERIENCE_LABELS[detail.experienceLevel] ||
                      detail.experienceLevel}
                  </p>
                </div>
                <div className="rounded-md border border-border-subtle bg-surface-raised p-3">
                  <p className="text-xs text-muted">Openings</p>
                  <p className="text-sm font-mono tabular-nums font-medium text-foreground mt-0.5">
                    {detail.openings ?? 1}
                  </p>
                </div>
                <div className="rounded-md border border-border-subtle bg-surface-raised p-3">
                  <p className="text-xs text-muted">Compensation</p>
                  <p className="text-sm font-mono tabular-nums font-medium text-foreground mt-0.5">
                    {stipend || 'Not specified'}
                  </p>
                </div>
                <div className="rounded-md border border-border-subtle bg-surface-raised p-3">
                  <p className="text-xs text-muted">Deadline</p>
                  <p
                    className={`text-sm font-medium mt-0.5 ${
                      deadline.closesSoon
                        ? 'text-warning-foreground'
                        : deadline.expired
                          ? 'text-danger-text'
                          : 'text-foreground'
                    }`}
                  >
                    {deadline.label || 'Open until filled'}
                  </p>
                </div>
              </div>

              {Array.isArray(detail.requiredSkills) &&
                detail.requiredSkills.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      Required skills
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {detail.requiredSkills.map((skillName) => {
                        const matched = viewerSkillKeys.has(
                          skillName.toLowerCase(),
                        );
                        return (
                          <Badge
                            key={skillName}
                            variant={matched ? 'success' : 'neutral'}
                          >
                            {matched && (
                              <CheckCircle2
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            )}
                            <span>{skillName}</span>
                          </Badge>
                        );
                      })}
                    </div>
                  </div>
                )}

              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Description
                </h3>
                <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line break-words">
                  {detail.description}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          {detail.poster && (
            <Card>
              <CardHeader>
                <CardTitle>Posted by</CardTitle>
              </CardHeader>
              <CardContent className="pb-6 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <Avatar
                    src={detail.poster.avatar?.url || ''}
                    name={detail.poster.name}
                    size="md"
                  />
                  <div className="min-w-0">
                    <Link
                      to={`/u/${detail.poster.id}`}
                      className="text-sm font-semibold text-foreground hover:text-accent-text block truncate"
                    >
                      {detail.poster.name}
                    </Link>
                    {detail.poster.headline && (
                      <p className="text-xs text-muted line-clamp-2">
                        {detail.poster.headline}
                      </p>
                    )}
                  </div>
                </div>

                {Array.isArray(detail.poster.mentor?.expertise) &&
                  detail.poster.mentor.expertise.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {detail.poster.mentor.expertise.slice(0, 5).map((exp) => (
                        <Badge key={exp} variant="neutral">
                          {exp}
                        </Badge>
                      ))}
                    </div>
                  )}

                <Link
                  to={`/u/${detail.poster.id}`}
                  className="text-xs font-medium text-accent-text hover:underline self-start"
                >
                  View mentor profile
                </Link>
              </CardContent>
            </Card>
          )}

          {typeof detail.fit?.score === 'number' && !detail.fit?.needsProfile && (
            <Card>
              <CardHeader>
                <CardTitle>Your profile fit</CardTitle>
              </CardHeader>
              <CardContent className="pb-6 flex flex-col gap-3">
                <div className="flex items-center gap-4">
                  <FitRing
                    score={detail.fit.score}
                    confidence={detail.fit.confidence}
                    size={58}
                  />
                  <div className="text-xs text-muted flex flex-col gap-1">
                    {Array.isArray(detail.fit.reasons) &&
                      detail.fit.reasons.slice(0, 2).map((r, i) => (
                        <p key={i}>{r}</p>
                      ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="py-4 flex flex-col gap-2 text-xs text-muted">
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {OPPORTUNITY_WORK_MODE_LABELS[detail.workMode] ||
                    detail.workMode}
                  {detail.location ? ` · ${detail.location}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="font-mono tabular-nums text-foreground font-medium">
                    {detail.openings ?? 1}
                  </span>{' '}
                  opening{(detail.openings ?? 1) === 1 ? '' : 's'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Posted{' '}
                  {new Intl.DateTimeFormat(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  }).format(new Date(detail.createdAt))}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Apply Modal */}
      <Modal
        open={applyOpen}
        onClose={applying ? undefined : () => setApplyOpen(false)}
        size="lg"
        title={`Apply to ${detail.title}`}
        description="Review the frozen profile snapshot that will be shared with the mentor."
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="ghost"
              disabled={applying}
              onClick={() => setApplyOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="apply-opportunity-form"
              variant="primary"
              loading={applying}
            >
              Submit application
            </Button>
          </div>
        }
      >
        <form
          id="apply-opportunity-form"
          onSubmit={handleApplySubmit}
          className="max-h-[65vh] overflow-y-auto pr-1 flex flex-col gap-4"
        >
          {applyError && (
            <div
              role="alert"
              className="rounded-md bg-danger-subtle border border-danger/30 px-3.5 py-2.5 text-sm text-danger-text flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{applyError}</span>
            </div>
          )}

          <div className="rounded-lg border border-border bg-surface p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Profile snapshot shared with mentor
              </span>
              <Link
                to="/profile"
                className="text-xs font-medium text-accent-text hover:underline"
              >
                Edit profile
              </Link>
            </div>

            <div className="text-xs flex flex-col gap-1 text-muted">
              <p>
                <span className="font-medium text-foreground">Name:</span>{' '}
                {user?.name || '—'}
              </p>
              <p>
                <span className="font-medium text-foreground">Headline:</span>{' '}
                {profile?.headline || 'Not set'}
              </p>
              <p>
                <span className="font-medium text-foreground">Education:</span>{' '}
                {[
                  profileEdu.institution,
                  profileEdu.fieldOfStudy,
                  profileEdu.graduationYear,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Not set'}
              </p>
              <p>
                <span className="font-medium text-foreground">Skills:</span>{' '}
                {profileSkills.length > 0
                  ? profileSkills.map((s) => s.name).join(', ')
                  : 'None added yet'}
              </p>
              <p>
                <span className="font-medium text-foreground">Links:</span>{' '}
                {[profileLinks.github, profileLinks.linkedin, profileLinks.portfolio]
                  .filter(Boolean)
                  .join(' · ') || 'None added'}
              </p>
            </div>

            <div className="pt-2 border-t border-border-subtle flex items-center gap-2 text-xs text-muted">
              <ShieldCheck
                className="h-4 w-4 text-accent-text shrink-0"
                aria-hidden="true"
              />
              <span>
                Your email address and private account settings are never shared.
              </span>
            </div>
          </div>

          <Select
            label="Attach a resume (optional)"
            value={selectedResumeId}
            options={resumeOptions}
            hint="If attached, the mentor can download the PDF/DOCX until you withdraw or are not selected. Your AI resume analysis is never shared."
            onChange={(e) => setSelectedResumeId(e.target.value)}
          />

          <Textarea
            label="Cover note (optional)"
            rows={4}
            maxLength={1000}
            value={coverNote}
            placeholder="Briefly explain your interest, relevant skills, or availability..."
            hint={`${coverNote.length}/1000 characters`}
            onChange={(e) => setCoverNote(e.target.value)}
          />
        </form>
      </Modal>

      {/* Report Modal */}
      <Modal
        open={reportOpen}
        onClose={reporting ? undefined : () => setReportOpen(false)}
        size="sm"
        title="Report opportunity"
        description="Let us know why this listing violates SkillSync guidelines."
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="ghost"
              disabled={reporting}
              onClick={() => setReportOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="report-opportunity-form"
              variant="danger"
              loading={reporting}
            >
              Submit report
            </Button>
          </div>
        }
      >
        <form
          id="report-opportunity-form"
          onSubmit={handleReportSubmit}
          className="flex flex-col gap-4"
        >
          {reportError && (
            <div
              role="alert"
              className="rounded-md bg-danger-subtle border border-danger/30 px-3 py-2 text-xs text-danger-text"
            >
              {reportError}
            </div>
          )}

          <Select
            label="Reason"
            value={reportReason}
            options={REPORT_REASON_OPTIONS}
            onChange={(e) => setReportReason(e.target.value)}
          />

          <Textarea
            label="Details (optional)"
            rows={3}
            maxLength={300}
            value={reportDetails}
            placeholder="Share specific details for reviewers..."
            hint={`${reportDetails.length}/300 characters`}
            onChange={(e) => setReportDetails(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
