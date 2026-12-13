import { useEffect } from 'react';
import { ArrowRight, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CompletenessCard } from '../components/profile';
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  PageHeader,
  ProgressBar,
  Skeleton,
  SkeletonText,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useProfileStore } from '../store/profileStore';
import { useRoadmapStore } from '../store/roadmapStore';

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const completeness = useProfileStore((s) => s.completeness);
  const status = useProfileStore((s) => s.status);
  const error = useProfileStore((s) => s.error);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  const continueLearning = useRoadmapStore((s) => s.continueLearning);
  const fetchContinueLearning = useRoadmapStore((s) => s.fetchContinueLearning);

  useEffect(() => {
    fetchProfile().catch(() => {});
    fetchContinueLearning().catch(() => {});
  }, [fetchProfile, fetchContinueLearning]);

  const greeting = user?.name
    ? `Welcome, ${user.name}`
    : 'Your SkillSync workspace';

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
    </div>
  );
}
