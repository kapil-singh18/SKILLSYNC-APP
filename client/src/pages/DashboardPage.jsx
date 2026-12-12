import { Compass } from 'lucide-react';
import { EmptyState, PageHeader } from '../components/ui';

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-8">
      <PageHeader
        eyebrow="Workspace"
        title="Dashboard"
        description="Your SkillSync learning, mentorship, and career workspace."
      />

      <EmptyState
        icon={<Compass className="h-6 w-6" />}
        title="Your workspace is getting ready"
        description="Assessments, AI roadmaps, study rooms, and career matching will appear here as upcoming modules are enabled."
      />
    </div>
  );
}
