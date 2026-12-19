import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Circle,
  ClipboardList,
  Compass,
  ExternalLink,
  FileText,
  FolderKanban,
  Shield,
  Sparkles,
  UserPlus,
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

const MS_24_HOURS = 24 * 60 * 60 * 1000;

async function runWithConcurrency(tasks, concurrency = 4) {
  const queue = [...tasks];
  const workers = Array.from(
    { length: Math.min(concurrency, queue.length) },
    async () => {
      while (queue.length > 0) {
        const nextTask = queue.shift();
        if (nextTask) {
          await nextTask().catch(() => {});
        }
      }
    },
  );
  await Promise.all(workers);
}

function WidgetSkeletonCard({ title }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="pb-5 flex flex-col gap-3">
        <Skeleton className="h-4 w-3/4" />
        <SkeletonText lines={2} />
      </CardContent>
    </Card>
  );
}

function computePrimaryNextStep({
  user,
  incomingPending,
  sessionSummary,
  nextSession,
  myTasks,
  completeness,
  primarySummary,
  continueLearning,
  continueStatus,
  mountNowMs,
}) {
  if (incomingPending > 0) {
    return {
      label: `Review ${incomingPending} connection request${incomingPending === 1 ? '' : 's'}`,
      description: 'Accept or decline incoming peer and mentorship invitations.',
      to: '/network?tab=requests',
      cta: 'Review requests',
    };
  }

  if (user?.role === 'mentor' && (sessionSummary?.pendingRequests ?? 0) > 0) {
    const count = sessionSummary.pendingRequests;
    return {
      label: `Respond to ${count} session request${count === 1 ? '' : 's'}`,
      description: 'Confirm or decline incoming 1-on-1 booking requests.',
      to: '/sessions?tab=requests',
      cta: 'Review requests',
    };
  }

  if (nextSession?.startsAt) {
    const startsMs = new Date(nextSession.startsAt).getTime();
    if (startsMs > mountNowMs && startsMs - mountNowMs <= MS_24_HOURS) {
      return {
        label: `Upcoming session: ${nextSession.topic}`,
        description: `Starts ${formatRelativeCountdown(nextSession.startsAt)}.`,
        to: '/sessions',
        cta: 'View session',
      };
    }
  }

  const overdueTasks = myTasks.filter(
    (t) => t.dueDate && new Date(t.dueDate).getTime() < mountNowMs,
  );
  if (overdueTasks.length > 0) {
    return {
      label: `${overdueTasks.length} overdue project task${overdueTasks.length === 1 ? '' : 's'}`,
      description: 'Catch up on assigned tasks past their target date.',
      to: '/projects',
      cta: 'Open projects',
    };
  }

  if (completeness && completeness.percent < 100) {
    return {
      label: `Complete your profile (${completeness.percent}%)`,
      description:
        completeness.nextMissing?.label ||
        'Finish remaining profile details for stronger recommendations.',
      to: '/profile',
      cta: 'Update profile',
    };
  }

  if (primarySummary && (!primarySummary.hasResume || !primarySummary.analyzedAt)) {
    return {
      label: primarySummary.hasResume
        ? 'Analyze your primary resume'
        : 'Upload your resume',
      description:
        'Extract skills and unlock personalized job fit scoring.',
      to: '/resume',
      cta: primarySummary.hasResume ? 'Analyze resume' : 'Upload resume',
    };
  }

  if (continueStatus === 'ready' && !continueLearning) {
    return {
      label: 'Create your first learning roadmap',
      description: 'Turn your target role and skill gaps into a weekly plan.',
      to: '/roadmaps',
      cta: 'Start roadmap',
    };
  }

  return null;
}

export default function DashboardPage() {
  const [mountNowMs] = useState(() => Date.now());
  const user = useAuthStore((s) => s.user);

  const profile = useProfileStore((s) => s.profile);
  const completeness = useProfileStore((s) => s.completeness);
  const profileStatus = useProfileStore((s) => s.status);
  const profileError = useProfileStore((s) => s.error);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  const continueLearning = useRoadmapStore((s) => s.continueLearning);
  const continueStatus = useRoadmapStore((s) => s.continueStatus);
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
  const dashboardSuggestedFetched = useJobStore(
    (s) => s.dashboardSuggestedFetched,
  );
  const fetchDashboardSuggested = useJobStore((s) => s.fetchDashboardSuggested);

  const applicationSummary = useApplicationStore((s) => s.summary);
  const applicationSummaryStatus = useApplicationStore((s) => s.summaryStatus);
  const fetchApplicationSummary = useApplicationStore((s) => s.fetchSummary);

  const sessionSummary = useSessionStore((s) => s.summary);
  const sessionSummaryStatus = useSessionStore((s) => s.summaryStatus);
  const fetchSessionSummary = useSessionStore((s) => s.fetchSummary);

  const [topPeers, setTopPeers] = useState([]);
  const [peersStatus, setPeersStatus] = useState('loading');

  const loadPeers = useCallback(async () => {
    setPeersStatus('loading');
    try {
      const res = await discoverMatchesApi({
        type: 'peer',
        limit: 3,
        insights: false,
      });
      setTopPeers(Array.isArray(res.items) ? res.items.slice(0, 3) : []);
      setPeersStatus('ready');
    } catch {
      setTopPeers([]);
      setPeersStatus('error');
    }
  }, []);

  useEffect(() => {
    let active = true;
    const tasks = [
      () =>
        useProfileStore.getState().status === 'ready'
          ? Promise.resolve()
          : fetchProfile(),
      () =>
        useRoadmapStore.getState().continueStatus === 'ready'
          ? Promise.resolve()
          : fetchContinueLearning(),
      () => fetchCounts(),
      () =>
        useProjectStore.getState().myTasksStatus === 'ready'
          ? Promise.resolve()
          : fetchMyTasks(),
      () => fetchPrimarySummary(),
      () => fetchDashboardSuggested(),
      () => fetchApplicationSummary(),
      () => fetchSessionSummary(),
      () =>
        active ? loadPeers() : Promise.resolve(),
    ];

    runWithConcurrency(tasks, 4);

    return () => {
      active = false;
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
    loadPeers,
  ]);

  const greeting = user?.name
    ? `Welcome back, ${user.name}`
    : 'Your SkillSync workspace';

  const incomingPending = counts?.incomingPending ?? 0;
  const mentorPendingSessions =
    user?.role === 'mentor' ? sessionSummary?.pendingRequests ?? 0 : 0;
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

  const primaryNextStep = computePrimaryNextStep({
    user,
    incomingPending,
    sessionSummary,
    nextSession,
    myTasks,
    completeness,
    primarySummary,
    continueLearning,
    continueStatus,
    mountNowMs,
  });

  const onboardingSteps = [
    {
      key: 'profile',
      label: 'Complete your profile',
      done: (completeness?.percent ?? 0) >= 100,
      to: '/profile',
    },
    {
      key: 'skills',
      label: 'Add at least 3 skills',
      done: (profile?.skills?.length ?? 0) >= 3,
      to: '/profile?tab=skills',
    },
    {
      key: 'resume',
      label: 'Upload a resume',
      done: Boolean(primarySummary?.hasResume),
      to: '/resume',
    },
    {
      key: 'peer',
      label: 'Find a peer or mentor',
      done:
        (counts?.accepted ?? 0) > 0 || (counts?.outgoingPending ?? 0) > 0,
      to: '/network',
    },
    {
      key: 'roadmap',
      label: 'Start a learning roadmap',
      done: Boolean(continueLearning),
      to: '/roadmaps',
    },
  ];
  const allOnboardingDone = onboardingSteps.every((step) => step.done);

  const hasPendingWidget = incomingPending > 0 || mentorPendingSessions > 0;
  const hasSessionWidget = Boolean(nextSession);
  const hasTasksWidget = myTasks.length > 0;
  const hasRoadmapWidget = Boolean(continueLearning);
  const hasMatchesWidget = topPeers.length > 0;
  const hasJobsWidget = dashboardSuggested.length > 0;
  const hasAppsWidget = Boolean(
    applicationSummary?.hasAnyData ||
      (user?.role === 'mentor' &&
        (applicationSummary?.mentor?.openPostsCount ?? 0) > 0),
  );
  const hasResumeWidget = Boolean(primarySummary?.hasResume);

  const anyWidgetHasData =
    hasPendingWidget ||
    hasSessionWidget ||
    hasTasksWidget ||
    hasRoadmapWidget ||
    hasMatchesWidget ||
    hasJobsWidget ||
    hasAppsWidget ||
    hasResumeWidget;

  const isLoadingCore =
    (profileStatus === 'loading' || profileStatus === 'idle') ||
    (continueStatus === 'loading' || continueStatus === 'idle') ||
    (myTasksStatus === 'loading' || myTasksStatus === 'idle') ||
    (primarySummaryStatus === 'loading' || primarySummaryStatus === 'idle') ||
    !dashboardSuggestedFetched ||
    (applicationSummaryStatus === 'loading' || applicationSummaryStatus === 'idle') ||
    (sessionSummaryStatus === 'loading' || sessionSummaryStatus === 'idle') ||
    peersStatus === 'loading';

  const showOnboardingChecklist =
    !isLoadingCore && !anyWidgetHasData && !allOnboardingDone;

  return (
    <div className="mx-auto max-w-6xl flex flex-col gap-6">
      <PageHeader
        eyebrow="Workspace"
        title={greeting}
        description="Focus on your next step and jump back into active learning, mentorship, and career work."
      />

      {primaryNextStep && (
        <Card variant="raised">
          <CardContent className="py-4 px-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-accent-subtle text-accent-text flex items-center justify-center shrink-0">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-medium text-accent-text">
                  Suggested next step
                </span>
                <h2 className="font-display text-base font-semibold text-foreground">
                  {primaryNextStep.label}
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  {primaryNextStep.description}
                </p>
              </div>
            </div>
            <Link to={primaryNextStep.to} className="shrink-0">
              <Button type="button" variant="primary" size="sm">
                <span>{primaryNextStep.cta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {showOnboardingChecklist && (
        <Card variant="raised">
          <CardHeader>
            <CardTitle>Get started on SkillSync</CardTitle>
          </CardHeader>
          <CardContent className="pb-6 flex flex-col gap-2.5">
            {onboardingSteps.map((step) => (
              <Link
                key={step.key}
                to={step.to}
                className="rounded-md border border-border-subtle bg-surface px-4 py-3 flex items-center justify-between gap-3 hover:border-border transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {step.done ? (
                    <CheckCircle2
                      className="h-5 w-5 text-success-foreground shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="h-5 w-5 text-muted shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`text-sm font-medium truncate ${
                      step.done ? 'text-muted line-through' : 'text-foreground'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-start">
        {user?.role === 'admin' && (
          <Card variant="raised">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-accent-text" aria-hidden="true" />
                  <CardTitle className="text-base">Admin</CardTitle>
                </div>
                <Badge variant="accent">Console</Badge>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-4">
              <p className="text-sm text-muted">
                Manage user accounts, review reported opportunities, and inspect the audit log.
              </p>
              <Link to="/admin" className="self-start">
                <Button type="button" variant="primary" size="sm">
                  <span>Open admin console</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {profileStatus === 'loading' && !completeness ? (
          <WidgetSkeletonCard title="Profile completeness" />
        ) : profileStatus === 'error' && !completeness ? (
          <ErrorState
            title="Profile unavailable"
            description={profileError || 'Could not load profile progress.'}
            onRetry={() => fetchProfile().catch(() => {})}
          />
        ) : !showOnboardingChecklist && completeness && completeness.percent < 100 ? (
          <CompletenessCard completeness={completeness} />
        ) : null}

        {hasPendingWidget && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <CardTitle className="text-base">Pending requests</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-3">
              {incomingPending > 0 && (
                <div className="rounded-md border border-border-subtle bg-surface-raised p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      <span className="font-mono tabular-nums">{incomingPending}</span>{' '}
                      connection request{incomingPending === 1 ? '' : 's'}
                    </p>
                    <p className="text-xs text-muted">Waiting in Network inbox</p>
                  </div>
                  <Link to="/network?tab=requests" className="text-xs font-medium text-accent-text hover:underline shrink-0">
                    View all
                  </Link>
                </div>
              )}
              {mentorPendingSessions > 0 && (
                <div className="rounded-md border border-border-subtle bg-surface-raised p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      <span className="font-mono tabular-nums">
                        {mentorPendingSessions}
                      </span>{' '}
                      session request{mentorPendingSessions === 1 ? '' : 's'}
                    </p>
                    <p className="text-xs text-muted">Awaiting confirmation</p>
                  </div>
                  <Link to="/sessions?tab=requests" className="text-xs font-medium text-accent-text hover:underline shrink-0">
                    View all
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {sessionSummaryStatus === 'loading' && !sessionSummary ? (
          <WidgetSkeletonCard title="Next session" />
        ) : sessionSummaryStatus === 'error' ? (
          <ErrorState
            title="Sessions unavailable"
            description="Could not check your upcoming mentorship sessions."
            onRetry={() => fetchSessionSummary({ force: true })}
          />
        ) : nextSession ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarClock
                    className="h-4 w-4 text-accent-text"
                    aria-hidden="true"
                  />
                  <CardTitle className="text-base">Next session</CardTitle>
                </div>
                <Badge
                  variant={
                    SESSION_STATUS_META[nextSession.status]?.variant || 'neutral'
                  }
                >
                  {SESSION_STATUS_META[nextSession.status]?.label ||
                    nextSession.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground truncate">
                  {nextSession.topic}
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  With {nextSessionOther?.name || 'Participant'} ·{' '}
                  <span className="font-mono tabular-nums">
                    {formatRelativeCountdown(nextSession.startsAt)}
                  </span>
                </p>
                <p className="text-xs font-mono tabular-nums text-muted mt-1">
                  {formatSessionDateTimeRange(
                    nextSession.startsAt,
                    nextSession.endsAt,
                    viewerTimezone,
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {canJoinNextSession && (
                  <a
                    href={nextSession.meetingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
                  >
                    <span>Join meeting</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
                <Link
                  to="/sessions"
                  className="text-xs font-medium text-accent-text hover:underline ml-auto inline-flex items-center gap-1"
                >
                  <span>View all</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {continueStatus === 'loading' && !continueLearning ? (
          <WidgetSkeletonCard title="Continue learning" />
        ) : continueStatus === 'error' ? (
          <ErrorState
            title="Roadmaps unavailable"
            description="Could not load your active learning roadmap."
            onRetry={() => fetchContinueLearning()}
          />
        ) : continueLearning ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-accent-text" aria-hidden="true" />
                  <CardTitle className="text-base">Continue learning</CardTitle>
                </div>
                <Link
                  to={`/roadmaps/${continueLearning.id}`}
                  className="text-xs font-medium text-accent-text hover:underline"
                >
                  Open
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground truncate">
                  {continueLearning.title}
                </h3>
                {continueLearning.nextStep && (
                  <p className="text-xs text-muted truncate mt-0.5">
                    Next: {continueLearning.nextStep.title}
                  </p>
                )}
              </div>
              <ProgressBar
                value={continueLearning.progress?.percent ?? 0}
                max={100}
                label={`${continueLearning.progress?.completedSteps ?? 0} of ${continueLearning.progress?.totalSteps ?? 0} steps`}
                showValue
              />
            </CardContent>
          </Card>
        ) : null}

        {myTasksStatus === 'loading' && myTasks.length === 0 ? (
          <WidgetSkeletonCard title="My tasks" />
        ) : myTasksStatus === 'error' ? (
          <ErrorState
            title="Tasks unavailable"
            description="Could not load your assigned project tasks."
            onRetry={() => fetchMyTasks()}
          />
        ) : hasTasksWidget ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderKanban
                    className="h-4 w-4 text-accent-text"
                    aria-hidden="true"
                  />
                  <CardTitle className="text-base">My tasks</CardTitle>
                </div>
                <Link
                  to="/projects"
                  className="text-xs font-medium text-accent-text hover:underline"
                >
                  View all
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-2">
              {myTasks.slice(0, 5).map((task) => {
                const isOverdue = Boolean(
                  task.dueDate &&
                    new Date(task.dueDate).getTime() < mountNowMs,
                );
                return (
                  <Link
                    key={task.id}
                    to={`/projects/${task.project}?task=${task.number}`}
                    className="rounded-md border border-border-subtle bg-surface-raised px-3 py-2 flex items-center justify-between gap-2 hover:border-border transition-colors"
                  >
                    <span className="text-xs font-medium text-foreground truncate">
                      <span className="font-mono text-muted mr-1.5">
                        #{task.number}
                      </span>
                      {task.title}
                    </span>
                    <Badge
                      variant={
                        isOverdue
                          ? 'danger'
                          : task.priority === 'high'
                            ? 'danger'
                            : task.priority === 'medium'
                              ? 'warning'
                              : 'neutral'
                      }
                      className="capitalize"
                    >
                      {isOverdue ? 'Overdue' : task.priority}
                    </Badge>
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        ) : null}

        {primarySummaryStatus === 'loading' && !primarySummary ? (
          <WidgetSkeletonCard title="Resume summary" />
        ) : primarySummaryStatus === 'error' ? (
          <ErrorState
            title="Resume unavailable"
            description="Could not load your primary resume summary."
            onRetry={() => fetchPrimarySummary({ force: true })}
          />
        ) : hasResumeWidget ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-accent-text" aria-hidden="true" />
                  <CardTitle className="text-base">Resume summary</CardTitle>
                </div>
                <Link
                  to={
                    primarySummary.analyzedAt && primarySummary.resumeId
                      ? `/resume/${primarySummary.resumeId}`
                      : '/resume'
                  }
                  className="text-xs font-medium text-accent-text hover:underline"
                >
                  View all
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground truncate">
                  {primarySummary.label || 'Primary resume'}
                </span>
                <Badge
                  variant={primarySummary.experienceLevel ? 'accent' : 'neutral'}
                  className="capitalize"
                >
                  {primarySummary.experienceLevel || primarySummary.status || 'uploaded'}
                </Badge>
              </div>
              {Array.isArray(primarySummary.topSkills) &&
                primarySummary.topSkills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {primarySummary.topSkills.slice(0, 4).map((skill) => (
                      <Badge key={skill.key} variant="neutral">
                        {skill.name}
                      </Badge>
                    ))}
                  </div>
                )}
            </CardContent>
          </Card>
        ) : null}

        {peersStatus === 'loading' ? (
          <WidgetSkeletonCard title="Matches for you" />
        ) : peersStatus === 'error' ? (
          <ErrorState
            title="Matches unavailable"
            description="Could not load peer recommendations right now."
            onRetry={loadPeers}
          />
        ) : hasMatchesWidget ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">Matches for you</CardTitle>
                <Link
                  to="/network"
                  className="text-xs font-medium text-accent-text hover:underline"
                >
                  View all
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-2.5">
              {topPeers.slice(0, 3).map((peer) => (
                <Link
                  key={peer.id}
                  to={`/u/${peer.id}`}
                  className="rounded-md border border-border-subtle bg-surface-raised p-3 flex items-center justify-between gap-3 hover:border-border transition-colors"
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
                </Link>
              ))}
            </CardContent>
          </Card>
        ) : null}

        {!dashboardSuggestedFetched ? (
          <WidgetSkeletonCard title="Jobs for you" />
        ) : hasJobsWidget ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Briefcase
                    className="h-4 w-4 text-accent-text"
                    aria-hidden="true"
                  />
                  <CardTitle className="text-base">Jobs for you</CardTitle>
                </div>
                <Link
                  to="/jobs?tab=for-you"
                  className="text-xs font-medium text-accent-text hover:underline"
                >
                  View all
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-2.5">
              {dashboardSuggested.slice(0, 3).map((job) => {
                const salaryText = formatJobSalary(job);
                return (
                  <Link
                    key={job.id || job.externalId}
                    to="/jobs?tab=for-you"
                    className="rounded-md border border-border-subtle bg-surface-raised p-3 flex items-start justify-between gap-2 hover:border-border transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground line-clamp-1">
                        {job.title}
                      </p>
                      <p className="text-xs text-muted truncate">
                        {[job.company, job.location].filter(Boolean).join(' · ')}
                      </p>
                      {salaryText && (
                        <p className="text-[11px] font-mono tabular-nums text-muted mt-0.5">
                          {salaryText}
                        </p>
                      )}
                    </div>
                    <FitRing
                      score={job.fit?.score}
                      confidence={job.fit?.confidence}
                      size={36}
                      showLabel={false}
                    />
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        ) : null}

        {applicationSummaryStatus === 'loading' && !applicationSummary ? (
          <WidgetSkeletonCard title="Applications" />
        ) : applicationSummaryStatus === 'error' ? (
          <ErrorState
            title="Applications unavailable"
            description="Could not load your application summary."
            onRetry={() => fetchApplicationSummary({ force: true })}
          />
        ) : hasAppsWidget ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardList
                    className="h-4 w-4 text-accent-text"
                    aria-hidden="true"
                  />
                  <CardTitle className="text-base">Applications</CardTitle>
                </div>
                <Link
                  to="/applications"
                  className="text-xs font-medium text-accent-text hover:underline"
                >
                  View all
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-3">
              {applicationSummary?.hasAnyData && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-md border border-border-subtle bg-surface-raised p-2.5">
                    <p className="text-xs text-muted">Tracked</p>
                    <p className="font-mono tabular-nums text-base font-semibold text-foreground">
                      {applicationSummary.tracked?.total ?? 0}
                    </p>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface-raised p-2.5">
                    <p className="text-xs text-muted">Opportunities</p>
                    <p className="font-mono tabular-nums text-base font-semibold text-foreground">
                      {applicationSummary.opportunity?.total ?? 0}
                    </p>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface-raised p-2.5">
                    <p className="text-xs text-muted">Interviews</p>
                    <p className="font-mono tabular-nums text-base font-semibold text-foreground">
                      {(applicationSummary.tracked?.byStatus?.interviewing ?? 0) +
                        (applicationSummary.opportunity?.byStatus?.interview ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface-raised p-2.5">
                    <p className="text-xs text-muted">Offers</p>
                    <p className="font-mono tabular-nums text-base font-semibold text-foreground">
                      {(applicationSummary.tracked?.byStatus?.offer ?? 0) +
                        (applicationSummary.opportunity?.byStatus?.offered ?? 0)}
                    </p>
                  </div>
                </div>
              )}

              {user?.role === 'mentor' &&
                (applicationSummary?.mentor?.openPostsCount ?? 0) > 0 && (
                  <Link
                    to="/opportunities?tab=mine"
                    className="rounded-md border border-border-subtle bg-surface-raised px-3 py-2 flex items-center justify-between gap-2 hover:border-border transition-colors"
                  >
                    <span className="text-xs text-foreground font-medium">
                      <span className="font-mono tabular-nums">
                        {applicationSummary.mentor.newApplicantsCount}
                      </span>{' '}
                      new applicant
                      {applicationSummary.mentor.newApplicantsCount === 1
                        ? ''
                        : 's'}{' '}
                      across {applicationSummary.mentor.openPostsCount} open post
                      {applicationSummary.mentor.openPostsCount === 1 ? '' : 's'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
                  </Link>
                )}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
