import { useEffect } from 'react';
import { Compass } from 'lucide-react';
import { CompletenessCard } from '../components/profile';
import {
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  SkeletonText,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useProfileStore } from '../store/profileStore';

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const completeness = useProfileStore((s) => s.completeness);
  const status = useProfileStore((s) => s.status);
  const error = useProfileStore((s) => s.error);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  useEffect(() => {
    fetchProfile().catch(() => {});
  }, [fetchProfile]);

  const greeting = user?.name
    ? `Welcome, ${user.name}. Your workspace is getting ready`
    : 'Your workspace is getting ready';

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

      <EmptyState
        icon={<Compass className="h-6 w-6" />}
        title={greeting}
        description="Assessments, AI roadmaps, study rooms, and career matching will appear here as upcoming modules are enabled."
      />
    </div>
  );
}

