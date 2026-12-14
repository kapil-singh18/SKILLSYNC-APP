import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ChevronRight,
  Map as MapIcon,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Pagination,
  ProgressBar,
  Select,
  Skeleton,
  SkeletonText,
  Spinner,
  Tabs,
} from '../components/ui';
import { useProfileStore } from '../store/profileStore';
import { useRoadmapStore } from '../store/roadmapStore';

const VALID_TABS = new Set(['active', 'completed', 'archived']);
const WEEKLY_HOUR_OPTIONS = [
  { value: '2', label: '2 hours / week' },
  { value: '4', label: '4 hours / week' },
  { value: '6', label: '6 hours / week' },
  { value: '8', label: '8 hours / week' },
  { value: '10', label: '10 hours / week' },
  { value: '15', label: '15 hours / week' },
  { value: '20', label: '20 hours / week' },
];
const DURATION_WEEK_OPTIONS = [
  { value: '4', label: '4 weeks' },
  { value: '8', label: '8 weeks' },
  { value: '12', label: '12 weeks' },
  { value: '16', label: '16 weeks' },
  { value: '24', label: '24 weeks' },
];
const LEVEL_OPTIONS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];
const LEVEL_ORDER = { beginner: 1, intermediate: 2, advanced: 3 };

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

function getCurrentWeek(roadmap) {
  if (!roadmap) return 1;
  if (roadmap.status === 'completed') return roadmap.durationWeeks || 1;
  if (roadmap.nextStep?.plannedWeek) {
    return Math.min(roadmap.durationWeeks || 1, roadmap.nextStep.plannedWeek);
  }
  const startedMs = roadmap.startedAt ? new Date(roadmap.startedAt).getTime() : Date.now();
  const elapsedWeeks = Math.max(
    1,
    Math.ceil((Date.now() - startedMs) / (7 * 24 * 60 * 60 * 1000)),
  );
  return Math.min(roadmap.durationWeeks || 1, elapsedWeeks);
}

function inferBestSkillLevel(goalText, profileSkills = []) {
  if (!goalText || !Array.isArray(profileSkills) || profileSkills.length === 0) {
    return null;
  }
  const lower = goalText.toLowerCase();
  let best = null;
  for (const skill of profileSkills) {
    const name = (skill?.name || '').toLowerCase();
    if (!name) continue;
    if (lower.includes(name) || name.includes(lower)) {
      if (!best || (LEVEL_ORDER[skill.level] || 0) > (LEVEL_ORDER[best] || 0)) {
        best = skill.level;
      }
    }
  }
  return best;
}

function formatGenerationError(error) {
  if (!error) return null;
  switch (error.code) {
    case 'GOAL_NOT_SUPPORTED':
      return {
        message:
          error.message ||
          'Please enter a clear learning or skill goal (for example, "Build a TypeScript GraphQL API").',
        retryable: false,
      };
    case 'DUPLICATE_ROADMAP':
      return {
        message:
          'You already have an active roadmap for this learning goal. Open it from your Active tab or try a more specific goal.',
        retryable: false,
      };
    case 'ROADMAP_LIMIT':
      return {
        message:
          'You already have 5 active roadmaps. Archive or complete one before creating another.',
        retryable: false,
      };
    case 'GENERATION_IN_PROGRESS':
      return {
        message:
          'A roadmap is already being generated for your account. Please wait a moment.',
        retryable: false,
      };
    case 'RATE_LIMIT_EXCEEDED':
      return {
        message: error.message || 'Generation limit reached. Please try again later.',
        retryable: false,
      };
    case 'SERVICE_NOT_CONFIGURED':
      return {
        message:
          error.message ||
          'AI roadmap generation is not configured on this server yet.',
        retryable: false,
      };
    default:
      return {
        message:
          error.message ||
          'Could not generate your roadmap right now. Please try again.',
        retryable: true,
      };
  }
}

export default function RoadmapsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = VALID_TABS.has(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'active';
  const rawGoalParam = searchParams.get('goal') || '';
  const initialGoalPrefill = rawGoalParam
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 120);

  const profile = useProfileStore((s) => s.profile);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  const roadmaps = useRoadmapStore((s) => s.roadmaps);
  const activeCount = useRoadmapStore((s) => s.activeCount);
  const activeLimit = useRoadmapStore((s) => s.activeLimit);
  const pagination = useRoadmapStore((s) => s.pagination);
  const listStatus = useRoadmapStore((s) => s.listStatus);
  const listError = useRoadmapStore((s) => s.listError);
  const generationStatus = useRoadmapStore((s) => s.generationStatus);
  const generationError = useRoadmapStore((s) => s.generationError);
  const suggestions = useRoadmapStore((s) => s.suggestions);

  const fetchList = useRoadmapStore((s) => s.fetchList);
  const fetchSuggestions = useRoadmapStore((s) => s.fetchSuggestions);
  const generate = useRoadmapStore((s) => s.generate);
  const resetGeneration = useRoadmapStore((s) => s.resetGeneration);

  const [activeTab, setActiveTab] = useState(initialTab);
  const [createOpen, setCreateOpen] = useState(() => Boolean(initialGoalPrefill));

  const [goal, setGoal] = useState(() => initialGoalPrefill);
  const [startingLevel, setStartingLevel] = useState('beginner');
  const [levelTouched, setLevelTouched] = useState(false);
  const [weeklyHours, setWeeklyHours] = useState('6');
  const [durationWeeks, setDurationWeeks] = useState('8');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    fetchList({ status: activeTab, page: 1 }).catch(() => {});
  }, [fetchList, activeTab]);

  useEffect(() => {
    fetchSuggestions().catch(() => {});
    if (!profile) {
      fetchProfile().catch(() => {});
    }
  }, [fetchSuggestions, fetchProfile, profile]);

  const profileSkills = useMemo(() => profile?.skills || [], [profile]);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const openCreateModal = () => {
    resetGeneration();
    setGoal('');
    setStartingLevel('beginner');
    setLevelTouched(false);
    setWeeklyHours('6');
    setDurationWeeks('8');
    setFormError('');
    setCreateOpen(true);
    fetchSuggestions().catch(() => {});
  };

  const closeCreateModal = () => {
    if (generationStatus === 'generating') return;
    setCreateOpen(false);
    resetGeneration();
    if (searchParams.has('goal')) {
      const next = new URLSearchParams(searchParams);
      next.delete('goal');
      setSearchParams(next, { replace: true });
    }
  };

  const handleGoalChange = (nextGoal) => {
    setGoal(nextGoal);
    if (formError) setFormError('');
    if (!levelTouched) {
      const matchedLevel = inferBestSkillLevel(nextGoal, profileSkills);
      if (matchedLevel) {
        setStartingLevel(matchedLevel);
      }
    }
  };

  const handlePickSuggestion = (goalText, explicitLevel = null) => {
    setGoal(goalText.slice(0, 120));
    if (formError) setFormError('');
    if (explicitLevel) {
      setStartingLevel(explicitLevel);
      setLevelTouched(false);
    } else if (!levelTouched) {
      const matched = inferBestSkillLevel(goalText, profileSkills);
      if (matched) setStartingLevel(matched);
    }
  };

  const submitGeneration = async () => {
    const trimmed = goal.trim();
    if (trimmed.length < 3) {
      setFormError('Enter a learning goal of at least 3 characters.');
      return;
    }
    setFormError('');
    try {
      const created = await generate({
        goal: trimmed,
        startingLevel,
        weeklyHours: Number(weeklyHours),
        durationWeeks: Number(durationWeeks),
      });
      setCreateOpen(false);
      navigate(`/roadmaps/${created.id}`);
    } catch {
      // Error surfaced via generationError in modal
    }
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    submitGeneration();
  };

  const isGenerating = generationStatus === 'generating';
  const activeLimitReached = activeCount >= activeLimit;
  const parsedGenError = formatGenerationError(generationError);

  const renderTabContent = () => {
    if (listStatus === 'loading' && roadmaps.length === 0) {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardContent className="py-6 flex flex-col gap-3">
              <Skeleton className="h-5 w-48" />
              <SkeletonText lines={3} />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-6 flex flex-col gap-3">
              <Skeleton className="h-5 w-44" />
              <SkeletonText lines={3} />
            </CardContent>
          </Card>
        </div>
      );
    }

    if (listStatus === 'error' && roadmaps.length === 0) {
      return (
        <ErrorState
          title="Unable to load roadmaps"
          description={listError || 'Please try again.'}
          onRetry={() =>
            fetchList({ status: activeTab, page: pagination.page || 1 }).catch(() => {})
          }
        />
      );
    }

    if (roadmaps.length === 0) {
      const emptyCopy =
        activeTab === 'completed'
          ? {
              title: 'No completed roadmaps yet',
              description:
                'Finish every step in an active roadmap to move it here and celebrate your milestone.',
            }
          : activeTab === 'archived'
            ? {
                title: 'No archived roadmaps',
                description:
                  'Roadmaps you archive are kept safely out of your active list and can be restored anytime.',
              }
            : {
                title: 'No active roadmaps yet',
                description:
                  'Create a personalized learning roadmap tailored to your current skills, weekly hours, and target timeline.',
              };

      return (
        <EmptyState
          icon={<MapIcon className="h-6 w-6" />}
          title={emptyCopy.title}
          description={emptyCopy.description}
          action={
            activeTab === 'active' && !activeLimitReached ? (
              <Button type="button" variant="primary" onClick={openCreateModal}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New roadmap</span>
              </Button>
            ) : null
          }
        />
      );
    }

    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {roadmaps.map((item) => {
            const currentWeek = getCurrentWeek(item);
            const totalWeeks = item.durationWeeks || 1;
            const percent = item.progress?.percent ?? 0;

            return (
              <Card
                key={item.id}
                variant="interactive"
                className="flex flex-col justify-between"
              >
                <CardContent className="py-5 flex flex-col gap-4 flex-1">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        to={`/roadmaps/${item.id}`}
                        className="font-display text-lg font-semibold text-foreground hover:text-accent-text transition-colors line-clamp-2"
                      >
                        {item.title}
                      </Link>
                      {item.status === 'completed' && (
                        <Badge variant="success">Completed</Badge>
                      )}
                      {item.status === 'archived' && (
                        <Badge variant="neutral">Archived</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted line-clamp-2">{item.goal}</p>
                  </div>

                  <ProgressBar
                    value={percent}
                    max={100}
                    label={`${item.progress?.completedSteps ?? 0} of ${item.progress?.totalSteps ?? 0} steps`}
                    showValue
                  />

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted font-mono tabular-nums">
                    <span>
                      Week {currentWeek} of {totalWeeks}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Target {formatDate(item.targetDate)}</span>
                  </div>

                  {item.nextStep && item.status === 'active' && (
                    <div className="pt-3 border-t border-border-subtle flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted truncate">
                        Next: <span className="text-foreground font-medium">{item.nextStep.title}</span>
                      </span>
                      <span className="text-muted font-mono tabular-nums shrink-0">
                        Wk {item.nextStep.plannedWeek}
                      </span>
                    </div>
                  )}

                  {item.status === 'completed' && item.completedAt && (
                    <div className="pt-3 border-t border-border-subtle text-xs text-muted">
                      Completed {formatDate(item.completedAt)}
                    </div>
                  )}
                </CardContent>

                <div className="px-6 pb-5 pt-1 flex items-center justify-end">
                  <Link
                    to={`/roadmaps/${item.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text hover:underline"
                  >
                    <span>Open roadmap</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>

        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          onPageChange={(nextPage) =>
            fetchList({ status: activeTab, page: nextPage }).catch(() => {})
          }
        />
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-6 pb-12">
      <PageHeader
        eyebrow="Learning paths"
        title="Roadmaps"
        description="Structured week-by-week learning plans tailored to your current skills and available hours."
        action={
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={activeLimitReached}
            onClick={openCreateModal}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New roadmap</span>
          </Button>
        }
      />

      {activeLimitReached && (
        <div
          role="status"
          className="rounded-lg border border-warning/40 bg-warning-subtle px-4 py-3 text-sm text-warning-foreground flex items-start gap-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            You have reached the limit of {activeLimit} active roadmaps. Complete or archive an existing roadmap to create a new one.
          </span>
        </div>
      )}

      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        items={[
          { value: 'active', label: 'Active', content: renderTabContent() },
          { value: 'completed', label: 'Completed', content: renderTabContent() },
          { value: 'archived', label: 'Archived', content: renderTabContent() },
        ]}
      />

      <Modal
        open={createOpen}
        onClose={closeCreateModal}
        title="Create a learning roadmap"
        description="Describe what you want to learn and how much time you can commit each week."
        size="lg"
      >
        <form onSubmit={handleFormSubmit} className="flex flex-col gap-5" noValidate>
          {isGenerating && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-accent/40 bg-accent-subtle px-4 py-4 flex items-center gap-3"
            >
              <Spinner size="md" label="Generating roadmap" />
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-medium text-foreground">
                  Building your roadmap, this can take up to 30 seconds
                </p>
                <p className="text-xs text-muted">
                  Structuring phases, practical projects, and a weekly schedule around your study hours.
                </p>
              </div>
            </div>
          )}

          {parsedGenError && !isGenerating && (
            <div
              role="alert"
              className="rounded-md bg-danger-subtle border border-danger/30 p-3.5 text-sm text-danger-text flex flex-col gap-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{parsedGenError.message}</span>
              </div>
              {parsedGenError.retryable && (
                <div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={submitGeneration}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </Button>
                </div>
              )}
            </div>
          )}

          <Input
            label="Learning goal"
            placeholder="e.g. Master backend TypeScript and GraphQL APIs"
            value={goal}
            maxLength={120}
            disabled={isGenerating}
            error={formError}
            hint={`${goal.length}/120 characters`}
            onChange={(e) => handleGoalChange(e.target.value)}
          />

          {(suggestions.learningGoals.length > 0 ||
            suggestions.unverifiedSkills.length > 0) && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted">
                Suggestions from your profile
              </span>
              <div className="flex flex-wrap gap-2">
                {suggestions.learningGoals.map((item) => (
                  <button
                    key={`goal-${item}`}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => handlePickSuggestion(item)}
                    className="min-h-[34px] px-3 py-1 rounded-md border border-border bg-surface text-xs font-medium text-foreground hover:border-accent hover:bg-surface-raised transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {item}
                  </button>
                ))}
                {suggestions.unverifiedSkills.map((skill) => (
                  <button
                    key={`skill-${skill.key}`}
                    type="button"
                    disabled={isGenerating}
                    onClick={() =>
                      handlePickSuggestion(
                        `Advance my ${skill.name} skills`,
                        skill.level,
                      )
                    }
                    className="min-h-[34px] px-3 py-1 rounded-md border border-border bg-surface text-xs font-medium text-foreground hover:border-accent hover:bg-surface-raised transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {skill.name} ({skill.level})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Starting level"
              value={startingLevel}
              disabled={isGenerating}
              options={LEVEL_OPTIONS}
              onChange={(e) => {
                setStartingLevel(e.target.value);
                setLevelTouched(true);
              }}
            />

            <Select
              label="Weekly study time"
              value={weeklyHours}
              disabled={isGenerating}
              options={WEEKLY_HOUR_OPTIONS}
              onChange={(e) => setWeeklyHours(e.target.value)}
            />

            <Select
              label="Target duration"
              value={durationWeeks}
              disabled={isGenerating}
              options={DURATION_WEEK_OPTIONS}
              onChange={(e) => setDurationWeeks(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-border-subtle">
            <Button
              type="button"
              variant="ghost"
              disabled={isGenerating}
              onClick={closeCreateModal}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isGenerating}
              disabled={isGenerating || activeLimitReached}
            >
              <span>Generate roadmap</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
