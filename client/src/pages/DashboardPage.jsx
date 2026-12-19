import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Compass,
  FileText,
  FolderKanban,
  RefreshCw,
  Route,
  Shield,
  Users,
} from 'lucide-react';
import { OnboardingModal } from '../components/onboarding/OnboardingModal';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ProgressBar,
  Skeleton,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useDashboardStore } from '../store/dashboardStore';
import { useProfileStore } from '../store/profileStore';
import { useUiStore } from '../store/uiStore';

function getGreeting(timezone) {
  let hour;
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hour12: false,
      timeZone: timezone || undefined,
    }).format(new Date());
    hour = Number(formatted) % 24;
  } catch {
    hour = new Date().getHours();
  }
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatDateInTimezone(timezone) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      timeZone: timezone || undefined,
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  }
}

function formatSessionTime(iso, timezone) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone || undefined,
    }).format(new Date(iso));
  } catch {
    return String(iso || '');
  }
}

function formatRelativeCountdown(iso, nowMs) {
  const diffMs = new Date(iso).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Starting soon';
  const totalMins = Math.round(diffMs / 60000);
  if (totalMins < 60) return `In ${totalMins} min`;
  const hours = Math.floor(totalMins / 60);
  if (hours < 24) return `In ${hours} hr`;
  const days = Math.floor(hours / 24);
  return `In ${days} day${days === 1 ? '' : 's'}`;
}

function CompletenessRing({ percent = 0 }) {
  const size = 44;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-border)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute text-[10px] font-mono font-semibold text-foreground tabular-nums">
        {clamped}%
      </span>
    </div>
  );
}

function SectionError({ label, onRetry }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-danger/30 bg-danger-subtle p-4 flex items-center justify-between gap-3 text-sm text-danger-text"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">Could not load {label}.</span>
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={onRetry}>
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Retry</span>
      </Button>
    </div>
  );
}

function SectionSkeleton({ rows = 3 }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full rounded-md" />
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const summary = useDashboardStore((s) => s.summary);
  const status = useDashboardStore((s) => s.status);
  const fetchSummary = useDashboardStore((s) => s.fetchSummary);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  const checklistOpen = useUiStore((s) => s.gettingStartedOpen);
  const toggleChecklistOpen = useUiStore((s) => s.toggleGettingStartedOpen);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [mountNowMs] = useState(() => Date.now());

  useEffect(() => {
    fetchSummary().catch(() => {});
    fetchProfile().catch(() => {});

    const handleFocus = () => {
      fetchSummary({ fromFocus: true }).catch(() => {});
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [fetchSummary, fetchProfile]);

  const handleRetry = () => {
    fetchSummary({ force: true }).catch(() => {});
  };

  const loading = (status === 'idle' || status === 'loading') && !summary;
  const profileSection = summary?.profile;
  const statsSection = summary?.stats;
  const learningSection = summary?.learning;
  const matchesSection = summary?.matches;
  const jobsSection = summary?.jobs;
  const sessionSection = summary?.session;
  const tasksSection = summary?.tasks;
  const applicationsSection = summary?.applications;
  const activitySection = summary?.activity;
  const mentorDeskSection = summary?.mentorDesk;
  const adminSection = summary?.admin;

  const profileData = profileSection?.ok ? profileSection.data : null;
  const timezone = profileData?.timezone || 'UTC';
  const firstName = (user?.name || profileData?.name || 'there').split(' ')[0];
  const isMentor = user?.role === 'mentor';
  const isAdmin = user?.role === 'admin';

  const shouldShowOnboarding =
    !onboardingDismissed && user?.onboarding?.status === 'pending';

  // Derive single next-best step from live data
  const checklist = profileData?.checklist || null;
  const checklistItems = checklist
    ? [
        {
          key: 'profileReady',
          label: 'Complete your profile details',
          done: Boolean(checklist.profileReady),
          to: '/profile',
        },
        {
          key: 'hasSkills',
          label: 'Add at least 3 skills',
          done: Boolean(checklist.hasSkills),
          to: '/profile?tab=skills',
        },
        {
          key: 'hasAssessment',
          label: 'Verify a skill with an assessment',
          done: Boolean(checklist.hasAssessment),
          to: '/assessments',
        },
        {
          key: 'hasRoadmap',
          label: 'Create a learning roadmap',
          done: Boolean(checklist.hasRoadmap),
          to: '/roadmaps',
        },
        {
          key: 'hasResume',
          label: 'Upload a resume for analysis',
          done: Boolean(checklist.hasResume),
          to: '/resume',
        },
      ]
    : [];

  const completedChecklistCount = checklistItems.filter((i) => i.done).length;
  const nextChecklistItem = checklistItems.find((i) => !i.done) || null;
  const nextSession = sessionSection?.ok ? sessionSection.data?.next : null;

  let nextBestBanner = null;
  if (nextSession && nextSession.status === 'confirmed') {
    nextBestBanner = {
      title: `Upcoming session: ${nextSession.topic}`,
      description: `${formatSessionTime(nextSession.startsAt, timezone)} (${formatRelativeCountdown(nextSession.startsAt, mountNowMs)})`,
      cta: 'View sessions',
      to: '/sessions',
    };
  } else if (nextChecklistItem) {
    nextBestBanner = {
      title: `Next step: ${nextChecklistItem.label}`,
      description: 'Finish setup steps to unlock stronger matches and job fit insights.',
      cta: 'Continue',
      to: nextChecklistItem.to,
    };
  }

  return (
    <div className="mx-auto max-w-6xl flex flex-col gap-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              {formatDateInTimezone(timezone)}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground mt-1">
              {getGreeting(timezone)}, {firstName}
            </h1>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRetry}
            loading={status === 'refreshing'}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>

        {/* Next-best step banner */}
        {nextBestBanner && (
          <div className="rounded-xl border border-accent/30 bg-accent-subtle/40 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground">
                {nextBestBanner.title}
              </div>
              <p className="text-xs text-muted mt-0.5">{nextBestBanner.description}</p>
            </div>
            <Link to={nextBestBanner.to}>
              <Button type="button" variant="primary" size="sm">
                <span>{nextBestBanner.cta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        )}

        {/* Quick actions row */}
        <div className="flex flex-wrap gap-2">
          <Link to="/assessments">
            <Button type="button" variant="secondary" size="sm">
              <Award className="h-4 w-4" aria-hidden="true" />
              <span>Assess skill</span>
            </Button>
          </Link>
          <Link to="/roadmaps">
            <Button type="button" variant="secondary" size="sm">
              <Route className="h-4 w-4" aria-hidden="true" />
              <span>Roadmaps</span>
            </Button>
          </Link>
          <Link to="/projects">
            <Button type="button" variant="secondary" size="sm">
              <FolderKanban className="h-4 w-4" aria-hidden="true" />
              <span>Projects</span>
            </Button>
          </Link>
          <Link to="/jobs">
            <Button type="button" variant="secondary" size="sm">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              <span>Find jobs</span>
            </Button>
          </Link>
          {isMentor && (
            <Link to="/sessions">
              <Button type="button" variant="secondary" size="sm">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                <span>Set availability</span>
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Collapsible Getting started checklist */}
      {checklistItems.length > 0 && completedChecklistCount < checklistItems.length && (
        <Card>
          <button
            type="button"
            aria-expanded={checklistOpen}
            aria-controls="getting-started-panel"
            onClick={toggleChecklistOpen}
            className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left rounded-xl cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-sm font-semibold text-foreground">
                Getting started
              </span>
              <Badge variant="accent" className="font-mono tabular-nums">
                {completedChecklistCount}/{checklistItems.length}
              </Badge>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-muted shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${
                checklistOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>
          <div
            id="getting-started-panel"
            aria-hidden={!checklistOpen}
            className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
              checklistOpen
                ? 'grid-rows-[1fr] opacity-100 visible'
                : 'grid-rows-[0fr] opacity-0 invisible'
            }`}
          >
            <div className="overflow-hidden">
              <CardContent className="pb-5 pt-0 flex flex-col gap-3">
                <ProgressBar
                  value={Math.round(
                    (completedChecklistCount / checklistItems.length) * 100,
                  )}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {checklistItems.map((item) => (
                    <Link
                      key={item.key}
                      to={item.to}
                      tabIndex={checklistOpen ? undefined : -1}
                      className={`rounded-lg border px-3 py-2.5 flex items-center gap-2.5 text-sm transition-colors duration-150 ${
                        item.done
                          ? 'border-success/30 bg-success-subtle/30 text-muted line-through'
                          : 'border-border bg-surface hover:bg-surface-raised text-foreground'
                      }`}
                    >
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          item.done ? 'text-success-foreground' : 'text-muted'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </div>
          </div>
        </Card>
      )}

      {/* 6-tile stats row */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : statsSection && !statsSection.ok ? (
        <SectionError label="stats" onRetry={handleRetry} />
      ) : statsSection?.ok ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <Link
            to="/profile"
            className="rounded-xl border border-border bg-surface-raised p-4 flex items-center gap-3 hover:border-accent/40 transition-colors"
          >
            <CompletenessRing percent={statsSection.data.completenessPercent} />
            <div className="min-w-0">
              <div className="text-xs text-muted">Profile</div>
              <div className="text-sm font-semibold text-foreground truncate">
                Complete
              </div>
            </div>
          </Link>

          <Link
            to="/assessments"
            className="rounded-xl border border-border bg-surface-raised p-4 flex flex-col justify-between hover:border-accent/40 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Verified skills</span>
              <Award className="h-4 w-4 text-accent-text" aria-hidden="true" />
            </div>
            <div className="text-2xl font-display font-bold text-foreground font-mono tabular-nums mt-2">
              {statsSection.data.verifiedSkills}
              <span className="text-sm font-normal text-muted">
                /{statsSection.data.totalSkills}
              </span>
            </div>
          </Link>

          <Link
            to="/network?tab=connections"
            className="rounded-xl border border-border bg-surface-raised p-4 flex flex-col justify-between hover:border-accent/40 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Connections</span>
              <Users className="h-4 w-4 text-accent-text" aria-hidden="true" />
            </div>
            <div className="text-2xl font-display font-bold text-foreground font-mono tabular-nums mt-2">
              {statsSection.data.connections}
            </div>
          </Link>

          <Link
            to="/roadmaps"
            className="rounded-xl border border-border bg-surface-raised p-4 flex flex-col justify-between hover:border-accent/40 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Active roadmaps</span>
              <Route className="h-4 w-4 text-accent-text" aria-hidden="true" />
            </div>
            <div className="text-2xl font-display font-bold text-foreground font-mono tabular-nums mt-2">
              {statsSection.data.activeRoadmaps}
            </div>
          </Link>

          <Link
            to="/sessions"
            className="rounded-xl border border-border bg-surface-raised p-4 flex flex-col justify-between hover:border-accent/40 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Sessions</span>
              <CalendarClock className="h-4 w-4 text-accent-text" aria-hidden="true" />
            </div>
            <div className="text-2xl font-display font-bold text-foreground font-mono tabular-nums mt-2">
              {statsSection.data.upcomingSessions}
            </div>
          </Link>

          <Link
            to="/applications"
            className="rounded-xl border border-border bg-surface-raised p-4 flex flex-col justify-between hover:border-accent/40 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Tasks &amp; apps</span>
              <ClipboardList className="h-4 w-4 text-accent-text" aria-hidden="true" />
            </div>
            <div className="text-2xl font-display font-bold text-foreground font-mono tabular-nums mt-2">
              {statsSection.data.openTasks + statsSection.data.openApplications}
            </div>
          </Link>
        </div>
      ) : null}

      {/* Role-specific shortcuts */}
      {isMentor && mentorDeskSection && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Mentor desk</CardTitle>
              <Badge variant={mentorDeskSection.ok && mentorDeskSection.data.acceptingBookings ? 'success' : 'neutral'}>
                {mentorDeskSection.ok && mentorDeskSection.data.acceptingBookings
                  ? 'Accepting bookings'
                  : 'Bookings paused'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="pb-5">
            {!mentorDeskSection.ok ? (
              <SectionError label="mentor desk" onRetry={handleRetry} />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Link to="/sessions" className="rounded-lg border border-border bg-surface p-3 hover:border-accent/40">
                  <div className="text-xs text-muted">Pending requests</div>
                  <div className="text-xl font-mono font-bold text-foreground mt-1">
                    {mentorDeskSection.data.pendingSessions}
                  </div>
                </Link>
                <Link to="/sessions" className="rounded-lg border border-border bg-surface p-3 hover:border-accent/40">
                  <div className="text-xs text-muted">Upcoming confirmed</div>
                  <div className="text-xl font-mono font-bold text-foreground mt-1">
                    {mentorDeskSection.data.upcomingConfirmed}
                  </div>
                </Link>
                <Link to="/opportunities" className="rounded-lg border border-border bg-surface p-3 hover:border-accent/40">
                  <div className="text-xs text-muted">Open postings</div>
                  <div className="text-xl font-mono font-bold text-foreground mt-1">
                    {mentorDeskSection.data.openOpportunities}
                  </div>
                </Link>
                <Link to="/opportunities" className="rounded-lg border border-border bg-surface p-3 hover:border-accent/40">
                  <div className="text-xs text-muted">Pending applicants</div>
                  <div className="text-xl font-mono font-bold text-foreground mt-1">
                    {mentorDeskSection.data.pendingApplicants}
                  </div>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {isAdmin && adminSection && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <CardTitle>Admin overview</CardTitle>
              </div>
              <Link to="/admin" className="text-xs font-medium text-accent-text hover:underline">
                Open Admin panel
              </Link>
            </div>
          </CardHeader>
          <CardContent className="pb-5">
            {!adminSection.ok ? (
              <SectionError label="admin overview" onRetry={handleRetry} />
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <Link to="/admin" className="rounded-lg border border-border bg-surface p-3 hover:border-accent/40">
                  <div className="text-xs text-muted">Open reports</div>
                  <div className="text-xl font-mono font-bold text-foreground mt-1">
                    {adminSection.data.openReports}
                  </div>
                </Link>
                <Link to="/admin" className="rounded-lg border border-border bg-surface p-3 hover:border-accent/40">
                  <div className="text-xs text-muted">Active users</div>
                  <div className="text-xl font-mono font-bold text-foreground mt-1">
                    {adminSection.data.totalUsers}
                  </div>
                </Link>
                <Link to="/opportunities" className="rounded-lg border border-border bg-surface p-3 hover:border-accent/40">
                  <div className="text-xs text-muted">Open opportunities</div>
                  <div className="text-xl font-mono font-bold text-foreground mt-1">
                    {adminSection.data.activeOpportunities}
                  </div>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main & Side Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main column */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Learning */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Learning</CardTitle>
                <Link to="/roadmaps" className="text-xs font-medium text-accent-text hover:underline">
                  All roadmaps
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5 flex flex-col gap-4">
              {loading ? (
                <SectionSkeleton rows={3} />
              ) : !learningSection?.ok ? (
                <SectionError label="learning progress" onRetry={handleRetry} />
              ) : learningSection.data.roadmaps.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-6 text-center flex flex-col items-center gap-2">
                  <Route className="h-6 w-6 text-muted" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">No roadmaps yet</p>
                  <p className="text-xs text-muted">
                    Generate a phased learning roadmap from your goals.
                  </p>
                  <Link to="/roadmaps" className="mt-1">
                    <Button type="button" variant="primary" size="sm">
                      Create roadmap
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {learningSection.data.roadmaps.map((rm) => (
                    <Link
                      key={rm.id}
                      to={`/roadmaps/${rm.id}`}
                      className="rounded-lg border border-border bg-surface p-3.5 hover:border-accent/40 transition-colors flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground truncate">
                          {rm.title}
                        </span>
                        <span className="text-xs font-mono text-muted tabular-nums shrink-0">
                          {rm.progress.percent}%
                        </span>
                      </div>
                      <ProgressBar value={rm.progress.percent} />
                      {rm.nextStep && (
                        <div className="text-xs text-muted truncate">
                          Next: <span className="text-foreground">{rm.nextStep.title}</span>
                        </div>
                      )}
                    </Link>
                  ))}
                </div>
              )}

              {learningSection?.ok && learningSection.data.unverifiedSkills.length > 0 && (
                <div className="pt-2 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-muted mr-1">Verify next:</span>
                    {learningSection.data.unverifiedSkills.map((sk) => (
                      <Badge key={sk.key} variant="neutral">
                        {sk.name}
                      </Badge>
                    ))}
                  </div>
                  <Link to="/assessments" className="text-xs font-medium text-accent-text hover:underline">
                    Take assessment
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tasks */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Open tasks</CardTitle>
                <Link to="/projects" className="text-xs font-medium text-accent-text hover:underline">
                  All projects
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5">
              {loading ? (
                <SectionSkeleton rows={3} />
              ) : !tasksSection?.ok ? (
                <SectionError label="tasks" onRetry={handleRetry} />
              ) : tasksSection.data.items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-6 text-center flex flex-col items-center gap-2">
                  <FolderKanban className="h-6 w-6 text-muted" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">No open assigned tasks</p>
                  <Link to="/projects" className="mt-1">
                    <Button type="button" variant="secondary" size="sm">
                      Browse projects
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-border-subtle">
                  {tasksSection.data.items.map((task) => (
                    <Link
                      key={task.id}
                      to={`/projects/${task.projectId}`}
                      className="py-2.5 flex items-center justify-between gap-3 hover:bg-surface rounded-md px-2 -mx-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-foreground truncate">
                          {task.title}
                        </div>
                        <div className="text-xs text-muted truncate">
                          {task.projectTitle} · #{task.number}
                        </div>
                      </div>
                      <Badge
                        variant={task.column === 'in_progress' ? 'accent' : 'neutral'}
                        className="shrink-0"
                      >
                        {task.column === 'in_progress' ? 'In progress' : 'To do'}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Jobs (cached + saved only) */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Saved &amp; recent jobs</CardTitle>
                <Link to="/jobs" className="text-xs font-medium text-accent-text hover:underline">
                  Explore jobs
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5">
              {loading ? (
                <SectionSkeleton rows={3} />
              ) : !jobsSection?.ok ? (
                <SectionError label="jobs" onRetry={handleRetry} />
              ) : jobsSection.data.saved.length === 0 &&
                jobsSection.data.cached.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-6 text-center flex flex-col items-center gap-2">
                  <Briefcase className="h-6 w-6 text-muted" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">No saved or cached jobs yet</p>
                  <p className="text-xs text-muted">
                    Search live listings on the Jobs page to build your shortlist.
                  </p>
                  <Link to="/jobs" className="mt-1">
                    <Button type="button" variant="secondary" size="sm">
                      Open Jobs
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-border-subtle">
                  {jobsSection.data.saved.map((job) => (
                    <Link
                      key={`saved-${job.id}`}
                      to="/jobs?tab=saved"
                      className="py-2.5 flex items-center justify-between gap-3 hover:bg-surface rounded-md px-2 -mx-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-foreground truncate">
                          {job.title}
                        </div>
                        <div className="text-xs text-muted truncate">
                          {job.company || 'Company'} {job.location ? `· ${job.location}` : ''}
                        </div>
                      </div>
                      <Badge variant="accent" className="shrink-0">
                        Saved
                      </Badge>
                    </Link>
                  ))}
                  {jobsSection.data.saved.length === 0 &&
                    jobsSection.data.cached.map((job) => (
                      <Link
                        key={`cached-${job.id}`}
                        to="/jobs"
                        className="py-2.5 flex items-center justify-between gap-3 hover:bg-surface rounded-md px-2 -mx-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-foreground truncate">
                            {job.title}
                          </div>
                          <div className="text-xs text-muted truncate">
                            {job.company || 'Company'} {job.location ? `· ${job.location}` : ''}
                          </div>
                        </div>
                        <Badge variant="neutral" className="shrink-0 uppercase">
                          {job.country}
                        </Badge>
                      </Link>
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Side column */}
        <div className="flex flex-col gap-6">
          {/* Next session */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Next session</CardTitle>
                <Link to="/sessions" className="text-xs font-medium text-accent-text hover:underline">
                  All sessions
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5">
              {loading ? (
                <SectionSkeleton rows={1} />
              ) : !sessionSection?.ok ? (
                <SectionError label="sessions" onRetry={handleRetry} />
              ) : !sessionSection.data.next ? (
                <div className="rounded-lg border border-dashed border-border p-5 text-center flex flex-col items-center gap-2">
                  <CalendarClock className="h-5 w-5 text-muted" aria-hidden="true" />
                  <p className="text-xs text-muted">No upcoming mentoring sessions.</p>
                  <Link to="/network?tab=connections" className="text-xs font-medium text-accent-text hover:underline">
                    View connections
                  </Link>
                </div>
              ) : (
                <Link
                  to="/sessions"
                  className="rounded-lg border border-border bg-surface p-3.5 flex flex-col gap-2 hover:border-accent/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground truncate">
                      {sessionSection.data.next.topic}
                    </span>
                    <Badge
                      variant={
                        sessionSection.data.next.status === 'confirmed'
                          ? 'success'
                          : 'warning'
                      }
                      className="capitalize shrink-0"
                    >
                      {sessionSection.data.next.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted">
                    {formatSessionTime(sessionSection.data.next.startsAt, timezone)}
                  </div>
                  {sessionSection.data.next.withUser && (
                    <div className="flex items-center gap-2 pt-1">
                      <Avatar
                        src={sessionSection.data.next.withUser.avatarUrl}
                        name={sessionSection.data.next.withUser.name}
                        size="xs"
                      />
                      <span className="text-xs font-medium text-foreground truncate">
                        {sessionSection.data.next.withUser.name}
                      </span>
                    </div>
                  )}
                </Link>
              )}
            </CardContent>
          </Card>

          {/* Matches */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Top peer matches</CardTitle>
                <Link to="/network" className="text-xs font-medium text-accent-text hover:underline">
                  Discover
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5">
              {loading ? (
                <SectionSkeleton rows={3} />
              ) : !matchesSection?.ok ? (
                <SectionError label="matches" onRetry={handleRetry} />
              ) : matchesSection.data.peers.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-5 text-center flex flex-col items-center gap-2">
                  <Compass className="h-5 w-5 text-muted" aria-hidden="true" />
                  <p className="text-xs text-muted">
                    Add skills and availability to discover peer matches.
                  </p>
                  <Link to="/profile?tab=skills" className="text-xs font-medium text-accent-text hover:underline">
                    Update skills
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {matchesSection.data.peers.map((peer) => (
                    <Link
                      key={peer.id}
                      to={`/u/${peer.id}`}
                      className="flex items-center gap-3 rounded-lg border border-border bg-surface p-2.5 hover:border-accent/40 transition-colors"
                    >
                      <Avatar src={peer.avatarUrl} name={peer.name} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-foreground truncate">
                          {peer.name}
                        </div>
                        <div className="text-xs text-muted truncate">
                          {peer.headline || (peer.sharedSkills || []).join(', ') || peer.role}
                        </div>
                      </div>
                      <Badge variant="accent" className="font-mono tabular-nums shrink-0">
                        {peer.score}%
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Applications */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Applications</CardTitle>
                <Link to="/applications" className="text-xs font-medium text-accent-text hover:underline">
                  View tracker
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5">
              {loading ? (
                <SectionSkeleton rows={2} />
              ) : !applicationsSection?.ok ? (
                <SectionError label="applications" onRetry={handleRetry} />
              ) : applicationsSection.data.total === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-5 text-center flex flex-col items-center gap-2">
                  <FileText className="h-5 w-5 text-muted" aria-hidden="true" />
                  <p className="text-xs text-muted">No tracked applications yet.</p>
                  <Link to="/opportunities" className="text-xs font-medium text-accent-text hover:underline">
                    Browse opportunities
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {applicationsSection.data.recent.map((app) => (
                    <Link
                      key={app.id}
                      to="/applications"
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-foreground truncate">
                          {app.title}
                        </div>
                        <div className="text-xs text-muted truncate">
                          {app.organization}
                        </div>
                      </div>
                      <Badge variant="neutral" className="capitalize shrink-0">
                        {app.status}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent activity */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Recent activity</CardTitle>
                <Link to="/notifications" className="text-xs font-medium text-accent-text hover:underline">
                  All
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-5">
              {loading ? (
                <SectionSkeleton rows={3} />
              ) : !activitySection?.ok ? (
                <SectionError label="recent activity" onRetry={handleRetry} />
              ) : activitySection.data.items.length === 0 ? (
                <p className="text-xs text-muted text-center py-4">
                  You&apos;re all caught up.
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-border-subtle">
                  {activitySection.data.items.map((item) => (
                    <Link
                      key={item.id}
                      to={item.link || '/notifications'}
                      className="py-2 first:pt-0 last:pb-0 flex flex-col gap-0.5 hover:opacity-80"
                    >
                      <span className="text-xs font-medium text-foreground truncate">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-muted truncate">
                        {item.body}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <OnboardingModal
        open={shouldShowOnboarding}
        onClose={() => setOnboardingDismissed(true)}
        onCompleted={() => {
          setOnboardingDismissed(true);
          fetchSummary({ force: true }).catch(() => {});
        }}
      />
    </div>
  );
}
