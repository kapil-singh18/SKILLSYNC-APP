import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  ClipboardList,
  Compass,
  ExternalLink,
  FileText,
  FolderKanban,
  UserPlus,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatJobSalary } from '../api/jobs';
import { discoverMatchesApi } from '../api/matches';
import { SESSION_STATUS_META } from '../api/sessions';
import { FitRing } from '../components/jobs/FitRing';
import { CompletenessCard } from '../components/profile';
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
  PageHeader,
  ProgressBar,
  Skeleton,
  SkeletonText,
} from '../components/ui';
import { useApplicationStore } from '../store/applicationStore';
import { useAuthStore } from '../store/authStore';
import { useConnectionStore } from '../store/connectionStore';
import { useJobStore } from '../store/jobStore';
import { useProfileStore } from '../store/profileStore';
import { useProjectStore } from '../store/projectStore';
import { useResumeStore } from '../store/resumeStore';
import { useRoadmapStore } from '../store/roadmapStore';
import { useSessionStore } from '../store/sessionStore';
import {
  formatRelativeCountdown,
  formatSessionDateTimeRange,
  isJoinWindowOpen,
  resolveViewerTimezone,
} from '../utils/sessionTime';

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const completeness = useProfileStore((s) => s.completeness);
  const status = useProfileStore((s) => s.status);
  const error = useProfileStore((s) => s.error);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  const continueLearning = useRoadmapStore((s) => s.continueLearning);
  const fetchContinueLearning = useRoadmapStore((s) => s.fetchContinueLearning);

  const counts = useConnectionStore((s) => s.counts);
  const fetchCounts = useConnectionStore((s) => s.fetchCounts);

  const myTasks = useProjectStore((s) => s.myTasks);
  const myTasksStatus = useProjectStore((s) => s.myTasksStatus);
  const fetchMyTasks = useProjectStore((s) => s.fetchMyTasks);

  const primarySummary = useResumeStore((s) => s.primarySummary);
  const primarySummaryStatus = useResumeStore((s) => s.primarySummaryStatus);
  const fetchPrimarySummary = useResumeStore((s) => s.fetchPrimarySummary);

  const dashboardSuggested = useJobStore((s) => s.dashboardSuggested);
  const fetchDashboardSuggested = useJobStore((s) => s.fetchDashboardSuggested);

  const applicationSummary = useApplicationStore((s) => s.summary);
  const fetchApplicationSummary = useApplicationStore((s) => s.fetchSummary);

  const sessionSummary = useSessionStore((s) => s.summary);
  const fetchSessionSummary = useSessionStore((s) => s.fetchSummary);

  const [topPeers, setTopPeers] = useState([]);
  const [peersNeedsProfile, setPeersNeedsProfile] = useState(false);
  const [peersLoading, setPeersLoading] = useState(true);

  useEffect(() => {
    fetchProfile().catch(() => {});
    fetchContinueLearning().catch(() => {});
    fetchCounts().catch(() => {});
    fetchMyTasks().catch(() => {});
    fetchPrimarySummary().catch(() => {});
    fetchDashboardSuggested().catch(() => {});
    fetchApplicationSummary().catch(() => {});
    fetchSessionSummary().catch(() => {});

    let cancelled = false;
    discoverMatchesApi({ type: 'peer', limit: 3, insights: false })
      .then((res) => {
        if (cancelled) return;
        setPeersNeedsProfile(Boolean(res.needsProfile));
        setTopPeers(Array.isArray(res.items) ? res.items.slice(0, 3) : []);
      })
      .catch(() => {
        if (!cancelled) {
          setTopPeers([]);
        }
      })
      .finally(() => {
        if (!cancelled) setPeersLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    fetchProfile,
    fetchContinueLearning,
    fetchCounts,
    fetchMyTasks,
    fetchPrimarySummary,
    fetchDashboardSuggested,
    fetchApplicationSummary,
    fetchSessionSummary,
  ]);

  const greeting = user?.name
    ? `Welcome, ${user.name}`
    : 'Your SkillSync workspace';

  const incomingPending = counts?.incomingPending ?? 0;
  const viewerTimezone = resolveViewerTimezone(user?.profile?.timezone);
  const nextSession = sessionSummary?.next || null;
  const nextSessionOther = nextSession
    ? nextSession.viewerRole === 'mentor'
      ? nextSession.learner
      : nextSession.mentor
    : null;
  const canJoinNextSession = Boolean(
    nextSession &&
      nextSession.status === 'confirmed' &&
      nextSession.meetingLink &&
      isJoinWindowOpen(nextSession.startsAt, nextSession.endsAt),
  );

  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-8">
      <PageHeader
        eyebrow="Workspace"
        title="Dashboard"
        description="Your SkillSync learning, mentorship, and career workspace."
      />

      {status === 'loading' && !completeness ? (
        <Card>
          <CardContent className="py-6 flex flex-col gap-4">
            <Skeleton className="h-5 w-48" />
            <SkeletonText lines={2} />
          </CardContent>
        </Card>
      ) : status === 'error' && !completeness ? (
        <ErrorState
          title="Could not check profile completeness"
          description={error || 'Try refreshing to load your profile progress.'}
          onRetry={() => fetchProfile().catch(() => {})}
        />
      ) : (
        <CompletenessCard completeness={completeness} />
      )}

      {user?.role === 'mentor' && (sessionSummary?.pendingRequests ?? 0) > 0 && (
        <Card variant="raised">
          <CardContent className="py-4 px-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-warning-subtle text-warning-fg flex items-center justify-center shrink-0">
                <CalendarClock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  <span className="font-mono tabular-nums">
                    {sessionSummary.pendingRequests}
                  </span>{' '}
                  pending session request
                  {sessionSummary.pendingRequests === 1 ? '' : 's'}
                </p>
                <p className="text-xs text-muted">
                  Confirm or decline incoming 1-on-1 mentoring requests before they expire.
                </p>
              </div>
            </div>
            <Link to="/sessions?tab=requests" className="shrink-0">
              <Button type="button" variant="primary" size="sm">
                <span>Review requests</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {nextSession && (
        <Card variant="raised">
          <CardContent className="py-5 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="h-10 w-10 rounded-full bg-accent-subtle text-accent-text flex items-center justify-center shrink-0 mt-0.5">
                <CalendarClock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-accent-text">
                    Next session
                  </span>
                  <Badge
                    variant={
                      SESSION_STATUS_META[nextSession.status]?.variant || 'neutral'
                    }
                  >
                    {SESSION_STATUS_META[nextSession.status]?.label ||
                      nextSession.status}
                  </Badge>
                  <span className="text-xs font-mono tabular-nums text-muted">
                    {formatRelativeCountdown(nextSession.startsAt)}
                  </span>
                </div>
                <h2 className="font-display text-base font-semibold text-foreground truncate">
                  {nextSession.topic}
                </h2>
                <p className="text-xs text-muted">
                  With{' '}
                  <span className="font-medium text-foreground">
                    {nextSessionOther?.name || 'Participant'}
                  </span>
                  {' · '}
                  <span className="font-mono tabular-nums">
                    {formatSessionDateTimeRange(
                      nextSession.startsAt,
                      nextSession.endsAt,
                      viewerTimezone,
                    )}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canJoinNextSession && (
                <a
                  href={nextSession.meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-accent-foreground text-sm font-medium transition-colors"
                >
                  <span>Join meeting</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
              <Link to="/sessions">
                <Button type="button" variant="secondary" size="sm">
                  <span>Open sessions</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {incomingPending > 0 && (
        <Card variant="raised">
          <CardContent className="py-4 px-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-accent-subtle text-accent-text flex items-center justify-center shrink-0">
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  <span className="font-mono tabular-nums">{incomingPending}</span>{' '}
                  pending connection request{incomingPending === 1 ? '' : 's'}
                </p>
                <p className="text-xs text-muted">
                  Review incoming peer and mentorship invitations in your Network inbox.
                </p>
              </div>
            </div>
            <Link to="/network?tab=requests" className="shrink-0">
              <Button type="button" variant="primary" size="sm">
                <span>Review requests</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {continueLearning ? (
        <Card variant="raised">
          <CardContent className="py-6 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex flex-col gap-1 min-w-0">
                <span className="text-xs font-medium text-accent-text">
                  Continue learning
                </span>
                <h2 className="font-display text-xl font-semibold text-foreground truncate">
                  {continueLearning.title}
                </h2>
                {continueLearning.nextStep && (
                  <p className="text-sm text-muted">
                    Next step:{' '}
                    <span className="font-medium text-foreground">
                      {continueLearning.nextStep.title}
                    </span>{' '}
                    <span className="font-mono tabular-nums">
                      (Week {continueLearning.nextStep.plannedWeek} ·{' '}
                      {continueLearning.nextStep.estimatedHours}h)
                    </span>
                  </p>
                )}
              </div>

              <Link
                to={`/roadmaps/${continueLearning.id}`}
                className="shrink-0"
              >
                <Button type="button" variant="primary" size="sm">
                  <span>Open roadmap</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </div>

            <ProgressBar
              value={continueLearning.progress?.percent ?? 0}
              max={100}
              label={`${continueLearning.progress?.completedSteps ?? 0} of ${continueLearning.progress?.totalSteps ?? 0} steps`}
              showValue
            />
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          icon={<Compass className="h-6 w-6" />}
          title={greeting}
          description="Verify your skills through timed assessments or generate a personalized AI learning roadmap to start tracking your progress."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link to="/roadmaps">
                <Button type="button" variant="primary" size="sm">
                  Explore roadmaps
                </Button>
              </Link>
              <Link to="/assessments">
                <Button type="button" variant="secondary" size="sm">
                  Skill assessments
                </Button>
              </Link>
            </div>
          }
        />
      )}

      {primarySummaryStatus === 'loading' && !primarySummary ? (
        <Card>
          <CardContent className="py-5 flex flex-col gap-3">
            <Skeleton className="h-5 w-40" />
            <SkeletonText lines={2} />
          </CardContent>
        </Card>
      ) : primarySummary && !primarySummary.hasResume ? (
        <Card>
          <CardContent className="py-5 px-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-accent-subtle text-accent-text flex items-center justify-center shrink-0">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-foreground">
                  Upload your resume
                </h2>
                <p className="text-sm text-muted">
                  Extract your skills, get structured AI feedback, and run ATS formatting checks.
                </p>
              </div>
            </div>
            <Link to="/resume" className="shrink-0">
              <Button type="button" variant="secondary" size="sm">
                <span>Upload resume</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : primarySummary?.hasResume ? (
        <Card>
          <CardContent className="py-5 px-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-accent-subtle text-accent-text flex items-center justify-center shrink-0">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-semibold text-foreground truncate">
                    {primarySummary.label || 'Primary resume'}
                  </h2>
                  {primarySummary.experienceLevel ? (
                    <Badge variant="accent" className="capitalize">
                      {primarySummary.experienceLevel} level
                    </Badge>
                  ) : (
                    <Badge variant="neutral" className="capitalize">
                      {primarySummary.status || 'uploaded'}
                    </Badge>
                  )}
                </div>
                {Array.isArray(primarySummary.topSkills) &&
                primarySummary.topSkills.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {primarySummary.topSkills.slice(0, 3).map((skill) => (
                      <Badge key={skill.key} variant="neutral">
                        {skill.name}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">
                    Analyze your primary resume to view detected skills and improvement tips.
                  </p>
                )}
              </div>
            </div>
            <Link
              to={
                primarySummary.analyzedAt && primarySummary.resumeId
                  ? `/resume/${primarySummary.resumeId}`
                  : '/resume'
              }
              className="shrink-0"
            >
              <Button type="button" variant="secondary" size="sm">
                <span>
                  {primarySummary.analyzedAt ? 'View analysis' : 'Open resumes'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {myTasksStatus === 'ready' && myTasks.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <CardTitle>My tasks</CardTitle>
              </div>
              <Link
                to="/projects"
                className="text-sm font-medium text-accent-text hover:underline inline-flex items-center gap-1"
              >
                <span>Open projects</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="pb-6 flex flex-col gap-2">
            {myTasks.slice(0, 6).map((task) => (
              <Link
                key={task.id}
                to={`/projects/${task.project}?task=${task.number}`}
                className="rounded-md border border-border-subtle bg-surface-raised px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-border transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-mono tabular-nums text-muted shrink-0">
                    #{task.number}
                  </span>
                  <span className="text-sm font-medium text-foreground truncate">
                    {task.title}
                  </span>
                  <span className="hidden sm:inline text-xs text-muted truncate">
                    · {task.projectTitle}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge
                    variant={
                      task.priority === 'high'
                        ? 'danger'
                        : task.priority === 'medium'
                          ? 'warning'
                          : 'neutral'
                    }
                    className="capitalize"
                  >
                    {task.priority}
                  </Badge>
                  {task.dueDate && (
                    <span className="text-xs font-mono tabular-nums text-muted">
                      {new Intl.DateTimeFormat(undefined, {
                        month: 'short',
                        day: 'numeric',
                        timeZone: 'UTC',
                      }).format(new Date(task.dueDate))}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      {peersLoading ? (
        <Card>
          <CardContent className="py-6 flex flex-col gap-4">
            <Skeleton className="h-5 w-40" />
            <SkeletonText lines={3} />
          </CardContent>
        </Card>
      ) : peersNeedsProfile ? (
        <Card>
          <CardContent className="py-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Users className="h-5 w-5 text-accent-text shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-display text-base font-semibold text-foreground">
                  Matches for you
                </h2>
                <p className="text-sm text-muted">
                  Add skills and interests to your profile to unlock peer and mentor recommendations.
                </p>
              </div>
            </div>
            <Link to="/profile?tab=skills" className="shrink-0">
              <Button type="button" variant="secondary" size="sm">
                Update profile
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : topPeers.length > 0 ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Matches for you</CardTitle>
              <Link
                to="/network"
                className="text-sm font-medium text-accent-text hover:underline inline-flex items-center gap-1"
              >
                <span>Browse network</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="pb-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {topPeers.map((peer) => (
                <div
                  key={peer.id}
                  className="rounded-md border border-border bg-surface-raised p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={peer.avatar?.url || ''}
                        name={peer.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <Link
                          to={`/u/${peer.id}`}
                          className="text-sm font-semibold text-foreground hover:text-accent-text truncate block"
                        >
                          {peer.name}
                        </Link>
                        {peer.headline && (
                          <p className="text-xs text-muted truncate">
                            {peer.headline}
                          </p>
                        )}
                      </div>
                    </div>
                    <Badge variant="accent" className="font-mono tabular-nums">
                      {peer.score}%
                    </Badge>
                  </div>

                  {peer.insight && (
                    <p className="text-xs text-muted line-clamp-2">
                      {peer.insight}
                    </p>
                  )}

                  <Link
                    to={`/u/${peer.id}`}
                    className="text-xs font-medium text-accent-text hover:underline self-start"
                  >
                    View profile
                  </Link>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {dashboardSuggested.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <CardTitle>Jobs for you</CardTitle>
              </div>
              <Link
                to="/jobs"
                className="text-sm font-medium text-accent-text hover:underline inline-flex items-center gap-1"
              >
                <span>Browse jobs</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="pb-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {dashboardSuggested.slice(0, 3).map((job) => {
                const salaryText = formatJobSalary(job);
                return (
                  <div
                    key={job.id || job.externalId}
                    className="rounded-md border border-border bg-surface-raised p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to="/jobs?tab=for-you"
                          className="text-sm font-semibold text-foreground hover:text-accent-text line-clamp-2 block"
                        >
                          {job.title}
                        </Link>
                        <p className="text-xs text-muted truncate mt-0.5">
                          {[job.company, job.location].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <FitRing
                        score={job.fit?.score}
                        confidence={job.fit?.confidence}
                        size={42}
                        showLabel={false}
                      />
                    </div>

                    {salaryText && (
                      <p className="text-xs font-mono tabular-nums text-muted">
                        {salaryText}
                      </p>
                    )}

                    <Link
                      to="/jobs?tab=for-you"
                      className="text-xs font-medium text-accent-text hover:underline self-start"
                    >
                      View fit &amp; gaps
                    </Link>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {applicationSummary?.hasAnyData && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <CardTitle>Applications</CardTitle>
              </div>
              <Link
                to="/applications"
                className="text-sm font-medium text-accent-text hover:underline inline-flex items-center gap-1"
              >
                <span>Open tracker</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="pb-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-md border border-border-subtle bg-surface-raised p-3">
                <p className="text-xs text-muted">Tracked jobs</p>
                <p className="text-lg font-mono tabular-nums font-semibold text-foreground mt-0.5">
                  {applicationSummary.tracked?.total ?? 0}
                </p>
              </div>
              <div className="rounded-md border border-border-subtle bg-surface-raised p-3">
                <p className="text-xs text-muted">Interviews</p>
                <p className="text-lg font-mono tabular-nums font-semibold text-foreground mt-0.5">
                  {(applicationSummary.tracked?.byStatus?.interviewing ?? 0) +
                    (applicationSummary.opportunity?.byStatus?.interview ?? 0)}
                </p>
              </div>
              <div className="rounded-md border border-border-subtle bg-surface-raised p-3">
                <p className="text-xs text-muted">Opportunity apps</p>
                <p className="text-lg font-mono tabular-nums font-semibold text-foreground mt-0.5">
                  {applicationSummary.opportunity?.total ?? 0}
                </p>
              </div>
              <div className="rounded-md border border-border-subtle bg-surface-raised p-3">
                <p className="text-xs text-muted">Offers</p>
                <p className="text-lg font-mono tabular-nums font-semibold text-foreground mt-0.5">
                  {(applicationSummary.tracked?.byStatus?.offer ?? 0) +
                    (applicationSummary.opportunity?.byStatus?.offered ?? 0)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {user?.role === 'mentor' &&
        applicationSummary?.mentor &&
        applicationSummary.mentor.openPostsCount > 0 && (
          <Card variant="raised">
            <CardContent className="py-5 px-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-full bg-accent-subtle text-accent-text flex items-center justify-center shrink-0">
                  <Compass className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    <span className="font-mono tabular-nums">
                      {applicationSummary.mentor.newApplicantsCount}
                    </span>{' '}
                    new applicant
                    {applicationSummary.mentor.newApplicantsCount === 1
                      ? ''
                      : 's'}{' '}
                    across{' '}
                    <span className="font-mono tabular-nums">
                      {applicationSummary.mentor.openPostsCount}
                    </span>{' '}
                    open post
                    {applicationSummary.mentor.openPostsCount === 1 ? '' : 's'}
                  </p>
                  <p className="text-xs text-muted">
                    Review applicant snapshots and update stages in your posted opportunities.
                  </p>
                </div>
              </div>
              <Link to="/opportunities?tab=mine" className="shrink-0">
                <Button type="button" variant="secondary" size="sm">
                  <span>Review applicants</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}
    </div>
  );
}
