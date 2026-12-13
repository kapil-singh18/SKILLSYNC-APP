import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  MoreVertical,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dropdown,
  ErrorState,
  Modal,
  Skeleton,
  SkeletonText,
} from '../components/ui';
import { useProfileStore } from '../store/profileStore';
import { useRoadmapStore } from '../store/roadmapStore';
import { useToastStore } from '../store/toastStore';

const STEP_TYPE_META = {
  learn: { label: 'Learn', variant: 'neutral' },
  practice: { label: 'Practice', variant: 'accent' },
  project: { label: 'Project', variant: 'warning' },
  review: { label: 'Review', variant: 'success' },
};

function formatDate(dateStr) {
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

function ProgressRing({ percent = 0, completed = false }) {
  const size = 88;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-border)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={completed ? 'var(--color-success)' : 'var(--color-accent)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="font-display text-lg font-semibold tabular-nums text-foreground">
          {clamped}%
        </span>
      </div>
    </div>
  );
}

export default function RoadmapDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const profile = useProfileStore((s) => s.profile);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  const roadmap = useRoadmapStore((s) => s.activeRoadmap);
  const detailStatus = useRoadmapStore((s) => s.detailStatus);
  const detailError = useRoadmapStore((s) => s.detailError);
  const mutatingStatus = useRoadmapStore((s) => s.mutatingStatus);

  const fetchOne = useRoadmapStore((s) => s.fetchOne);
  const toggleStep = useRoadmapStore((s) => s.toggleStep);
  const archive = useRoadmapStore((s) => s.archive);
  const restore = useRoadmapStore((s) => s.restore);
  const remove = useRoadmapStore((s) => s.remove);
  const addToast = useToastStore((s) => s.addToast);

  const [collapsedPhases, setCollapsedPhases] = useState({});
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    if (id) {
      fetchOne(id).catch(() => {});
    }
    if (!profile) {
      fetchProfile().catch(() => {});
    }
  }, [id, fetchOne, fetchProfile, profile]);

  const profileSkillMap = useMemo(() => {
    const map = new Map();
    for (const skill of profile?.skills || []) {
      if (skill?.key) {
        map.set(skill.key, skill);
      }
    }
    return map;
  }, [profile]);

  const togglePhase = (phaseId) => {
    setCollapsedPhases((prev) => ({
      ...prev,
      [phaseId]: !prev[phaseId],
    }));
  };

  const handleStepToggle = async (step) => {
    if (!roadmap || roadmap.status === 'archived') return;
    try {
      const res = await toggleStep(roadmap.id, step.id, !step.completed);
      if (res?.status === 'completed' && roadmap.status !== 'completed') {
        addToast({
          variant: 'success',
          title: 'Roadmap completed',
          description: `You completed every step in "${roadmap.title}".`,
        });
      }
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Update failed',
        description: err.message || 'Could not update this step.',
      });
    }
  };

  const handleArchiveToggle = async () => {
    if (!roadmap) return;
    try {
      if (roadmap.status === 'archived') {
        await restore(roadmap.id);
        addToast({
          variant: 'success',
          title: 'Roadmap restored',
          description: 'Moved back to your active roadmaps.',
        });
      } else {
        await archive(roadmap.id);
        addToast({
          variant: 'info',
          title: 'Roadmap archived',
          description: 'You can restore it anytime from the Archived tab.',
        });
      }
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Action failed',
        description: err.message || 'Please try again.',
      });
    }
  };

  const handleDeleteConfirm = async () => {
    if (!roadmap) return;
    try {
      await remove(roadmap.id);
      setDeleteOpen(false);
      addToast({
        variant: 'info',
        title: 'Roadmap deleted',
        description: 'The roadmap has been permanently removed.',
      });
      navigate('/roadmaps', { replace: true });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Delete failed',
        description: err.message || 'Could not delete this roadmap.',
      });
    }
  };

  if (detailStatus === 'loading' && (!roadmap || roadmap.id !== id)) {
    return (
      <div className="mx-auto max-w-4xl flex flex-col gap-6">
        <Skeleton className="h-10 w-52" />
        <Card>
          <CardContent className="py-6 flex flex-col gap-4">
            <Skeleton className="h-6 w-72" />
            <SkeletonText lines={4} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (detailStatus === 'error' || !roadmap || roadmap.id !== id) {
    return (
      <div className="mx-auto max-w-2xl py-8 flex flex-col gap-4">
        <ErrorState
          title="Unable to load roadmap"
          description={detailError || 'This roadmap could not be found.'}
          onRetry={() => fetchOne(id).catch(() => {})}
        />
        <div className="flex justify-center">
          <Link to="/roadmaps">
            <Button type="button" variant="secondary">
              Back to roadmaps
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const isArchived = roadmap.status === 'archived';
  const progress = roadmap.progress || {
    completedSteps: 0,
    totalSteps: 0,
    completedHours: 0,
    totalHours: 0,
    percent: 0,
  };

  const statusBadgeVariant =
    roadmap.status === 'completed'
      ? 'success'
      : roadmap.status === 'archived'
        ? 'neutral'
        : 'accent';

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-6 pb-14">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/roadmaps"
          className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to roadmaps</span>
        </Link>

        <Dropdown
          align="right"
          trigger={
            <button
              type="button"
              aria-label="Roadmap actions"
              disabled={Boolean(mutatingStatus)}
              className="inline-flex items-center justify-center h-10 w-10 rounded-md border border-border bg-surface-raised text-foreground hover:bg-surface transition-colors cursor-pointer disabled:opacity-50"
            >
              <MoreVertical className="h-4 w-4" aria-hidden="true" />
            </button>
          }
          items={[
            {
              id: 'archive-toggle',
              label: isArchived ? 'Restore roadmap' : 'Archive roadmap',
              icon: isArchived ? (
                <RotateCcw className="h-4 w-4" />
              ) : (
                <Archive className="h-4 w-4" />
              ),
              onClick: handleArchiveToggle,
            },
            {
              id: 'delete',
              label: 'Delete roadmap',
              icon: <Trash2 className="h-4 w-4" />,
              danger: true,
              onClick: () => setDeleteOpen(true),
            },
          ]}
        />
      </div>

      {/* Header + summary */}
      <div className="flex flex-col gap-2 pb-2 border-b border-border-subtle">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant={statusBadgeVariant} className="capitalize">
            {roadmap.status}
          </Badge>
          <span className="text-xs text-muted capitalize">
            {roadmap.startingLevel} level
          </span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          {roadmap.title}
        </h1>
        <p className="text-sm sm:text-base text-muted leading-relaxed">
          {roadmap.summary}
        </p>
      </div>

      {/* Progress overview */}
      <Card variant="raised">
        <CardContent className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <ProgressRing
              percent={progress.percent}
              completed={roadmap.status === 'completed'}
            />
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium text-foreground">
                Overall progress
              </p>
              <p className="text-xs text-muted font-mono tabular-nums">
                {progress.completedSteps} of {progress.totalSteps} steps completed
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 text-sm">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted">Hours completed</span>
              <span className="font-mono tabular-nums font-medium text-foreground">
                {progress.completedHours} / {progress.totalHours}h
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted">Schedule</span>
              <span className="font-mono tabular-nums font-medium text-foreground">
                {roadmap.durationWeeks} wks · {roadmap.weeklyHours}h/wk
              </span>
            </div>
            <div className="flex flex-col gap-0.5 col-span-2 sm:col-span-1">
              <span className="text-xs text-muted">
                {roadmap.status === 'completed' ? 'Completed on' : 'Target date'}
              </span>
              <span className="font-mono tabular-nums font-medium text-foreground">
                {formatDate(
                  roadmap.status === 'completed' && roadmap.completedAt
                    ? roadmap.completedAt
                    : roadmap.targetDate,
                )}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {isArchived && (
        <div
          role="status"
          className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-muted flex flex-wrap items-center justify-between gap-3"
        >
          <span>
            This roadmap is archived. Restore it to track step progress again.
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={mutatingStatus === 'restoring'}
            onClick={handleArchiveToggle}
          >
            Restore roadmap
          </Button>
        </div>
      )}

      {/* Phases & Steps */}
      <div className="flex flex-col gap-4">
        {(roadmap.phases || []).map((phase, phaseIdx) => {
          const steps = phase.steps || [];
          const phaseDone = steps.filter((s) => s.completed).length;
          const phasePercent =
            steps.length > 0 ? Math.round((phaseDone / steps.length) * 100) : 0;
          const isCollapsed = Boolean(collapsedPhases[phase.id]);

          return (
            <section
              key={phase.id}
              aria-label={`Phase ${phaseIdx + 1}: ${phase.title}`}
              className="rounded-xl border border-border bg-surface overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={() => togglePhase(phase.id)}
                className="w-full px-5 py-4 text-left flex items-start justify-between gap-4 hover:bg-surface-raised transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="mt-0.5 text-muted shrink-0" aria-hidden="true">
                    {isCollapsed ? (
                      <ChevronRight className="h-5 w-5" />
                    ) : (
                      <ChevronDown className="h-5 w-5" />
                    )}
                  </span>
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-xs font-mono tabular-nums text-accent-text font-medium">
                        Phase {phaseIdx + 1}
                      </span>
                      <h2 className="font-display text-base sm:text-lg font-semibold text-foreground">
                        {phase.title}
                      </h2>
                    </div>
                    <p className="text-sm text-muted">{phase.description}</p>
                  </div>
                </div>

                <span className="text-xs font-mono tabular-nums text-muted shrink-0 pt-1">
                  {phaseDone}/{steps.length} · {phasePercent}%
                </span>
              </button>

              {!isCollapsed && (
                <div className="border-t border-border-subtle divide-y divide-border-subtle">
                  {steps.map((step) => {
                    const typeMeta = STEP_TYPE_META[step.type] || STEP_TYPE_META.learn;
                    const youtubeUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(step.searchQuery)}`;

                    return (
                      <div
                        key={step.id}
                        className="px-4 sm:px-5 py-4 flex items-start gap-3.5"
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={Boolean(step.completed)}
                          aria-label={`Mark "${step.title}" as ${step.completed ? 'incomplete' : 'complete'}`}
                          disabled={isArchived}
                          onClick={() => handleStepToggle(step)}
                          className="h-11 w-11 -m-2 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <span
                            className={`h-5 w-5 rounded-sm border flex items-center justify-center transition-colors ${
                              step.completed
                                ? 'border-accent bg-accent text-accent-foreground'
                                : 'border-border bg-surface-raised text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </button>

                        <div className="flex-1 min-w-0 flex flex-col gap-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h3
                              className={`text-sm sm:text-base font-medium leading-snug ${
                                step.completed
                                  ? 'line-through text-muted'
                                  : 'text-foreground'
                              }`}
                            >
                              {step.title}
                            </h3>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className="text-xs font-mono tabular-nums text-muted">
                                Week {step.plannedWeek} · {step.estimatedHours}h
                              </span>
                              <Badge variant={typeMeta.variant}>
                                {typeMeta.label}
                              </Badge>
                            </div>
                          </div>

                          <p className="text-sm text-muted leading-relaxed">
                            {step.description}
                          </p>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {(step.skillKeys || []).map((key) => {
                                const profileSkill = profileSkillMap.get(key);
                                if (profileSkill && profileSkill.verified) {
                                  return (
                                    <Badge key={key} variant="success">
                                      <CheckCircle2
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        Verified by assessment ({profileSkill.name})
                                      </span>
                                    </Badge>
                                  );
                                }
                                if (profileSkill && !profileSkill.verified) {
                                  return (
                                    <Link
                                      key={key}
                                      to={`/assessments?skill=${encodeURIComponent(profileSkill.key)}`}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
                                    >
                                      <span>Take assessment ({profileSkill.name})</span>
                                    </Link>
                                  );
                                }
                                return (
                                  <span key={key} className="text-xs text-muted">
                                    #{key}
                                  </span>
                                );
                              })}
                            </div>

                            <a
                              href={youtubeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-text hover:underline shrink-0"
                            >
                              <span>Find tutorials</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => {
          if (mutatingStatus !== 'deleting') setDeleteOpen(false);
        }}
        title="Delete this roadmap?"
        description="This action permanently deletes the roadmap and all step completion history."
        size="sm"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={mutatingStatus === 'deleting'}
              onClick={() => setDeleteOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={mutatingStatus === 'deleting'}
              onClick={handleDeleteConfirm}
            >
              Delete roadmap
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Are you sure you want to permanently delete{' '}
          <span className="font-medium text-foreground">{roadmap.title}</span>?
        </p>
      </Modal>
    </div>
  );
}
