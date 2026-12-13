import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  RotateCcw,
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  Pagination,
  Skeleton,
  SkeletonText,
  Tabs,
} from '../components/ui';
import { useAssessmentStore } from '../store/assessmentStore';

const LEVELS = ['beginner', 'intermediate', 'advanced'];
const LEVEL_ORDER = { beginner: 1, intermediate: 2, advanced: 3 };

function formatCountdown(targetIso, nowMs) {
  if (!targetIso) return '';
  const diff = new Date(targetIso).getTime() - nowMs;
  if (diff <= 0) return '';
  const totalSeconds = Math.ceil(diff / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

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

function isLevelVerifiedCovered(skill, level) {
  return (
    Boolean(skill?.verified) &&
    LEVEL_ORDER[skill.level] >= LEVEL_ORDER[level]
  );
}

function getLevelCooldown(skill, level, nowMs) {
  const iso = skill?.cooldowns?.[level];
  if (!iso) return null;
  return new Date(iso).getTime() > nowMs ? iso : null;
}

function pickInitialLevel(skill, nowMs) {
  if (!skill) return 'beginner';
  if (
    !isLevelVerifiedCovered(skill, skill.level) &&
    !getLevelCooldown(skill, skill.level, nowMs)
  ) {
    return skill.level;
  }
  for (const lvl of LEVELS) {
    if (!isLevelVerifiedCovered(skill, lvl) && !getLevelCooldown(skill, lvl, nowMs)) {
      return lvl;
    }
  }
  return skill.level || 'beginner';
}

export default function AssessmentsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'history' ? 'history' : 'skills';

  const skills = useAssessmentStore((s) => s.skills);
  const activeAttemptSummary = useAssessmentStore((s) => s.activeAttemptSummary);
  const dailyAttemptsUsed = useAssessmentStore((s) => s.dailyAttemptsUsed);
  const dailyLimit = useAssessmentStore((s) => s.dailyLimit);
  const skillsStatus = useAssessmentStore((s) => s.skillsStatus);
  const skillsError = useAssessmentStore((s) => s.skillsError);
  const starting = useAssessmentStore((s) => s.starting);

  const history = useAssessmentStore((s) => s.history);
  const historyPagination = useAssessmentStore((s) => s.historyPagination);
  const historyStatus = useAssessmentStore((s) => s.historyStatus);
  const historyError = useAssessmentStore((s) => s.historyError);

  const fetchSkills = useAssessmentStore((s) => s.fetchSkills);
  const fetchHistory = useAssessmentStore((s) => s.fetchHistory);
  const start = useAssessmentStore((s) => s.start);

  const [activeTab, setActiveTab] = useState(initialTab);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [modalSkill, setModalSkill] = useState(null);
  const [selectedLevelChoice, setSelectedLevelChoice] = useState(null);
  const [dismissedSkillParam, setDismissedSkillParam] = useState(null);
  const [startError, setStartError] = useState(null);

  const skillParam = searchParams.get('skill');

  useEffect(() => {
    fetchSkills().catch(() => {});
    fetchHistory(1).catch(() => {});
  }, [fetchSkills, fetchHistory]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
    if (nextTab === 'history') {
      fetchHistory(historyPagination.page || 1).catch(() => {});
    }
  };

  const preselectedSkill =
    !modalSkill &&
    activeTab === 'skills' &&
    skillParam &&
    dismissedSkillParam !== skillParam &&
    skillsStatus === 'ready' &&
    !activeAttemptSummary &&
    dailyAttemptsUsed < dailyLimit
      ? skills.find((s) => s.key === skillParam) || null
      : null;

  const activeModalSkill = modalSkill || preselectedSkill;
  const selectedLevel =
    selectedLevelChoice || pickInitialLevel(activeModalSkill, nowMs);

  const openStartModal = (skill) => {
    setModalSkill(skill);
    setSelectedLevelChoice(pickInitialLevel(skill, nowMs));
    setStartError(null);
  };

  const closeStartModal = () => {
    if (starting) return;
    setModalSkill(null);
    setSelectedLevelChoice(null);
    setStartError(null);
    if (skillParam) {
      setDismissedSkillParam(skillParam);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('skill');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleStartConfirm = async () => {
    if (!activeModalSkill || starting) return;
    setStartError(null);
    try {
      const attempt = await start({
        skillKey: activeModalSkill.key,
        level: selectedLevel,
      });
      setModalSkill(null);
      setSelectedLevelChoice(null);
      navigate(`/assessments/attempt/${attempt.attemptId}`);
    } catch (err) {
      setStartError({
        message: err.message || 'Could not start the assessment right now.',
        code: err.code || 'API_ERROR',
      });
    }
  };

  const dailyLimitReached = dailyAttemptsUsed >= dailyLimit;

  const skillsContent = (() => {
    if (skillsStatus === 'loading' && skills.length === 0) {
      return (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-full" />
          <SkeletonText lines={5} />
        </div>
      );
    }

    if (skillsStatus === 'error' && skills.length === 0) {
      return (
        <ErrorState
          title="Unable to load assessments"
          description={skillsError || 'Please try again.'}
          onRetry={() => fetchSkills().catch(() => {})}
        />
      );
    }

    return (
      <div className="flex flex-col gap-5">
        {activeAttemptSummary && (
          <div
            role="region"
            aria-label="Assessment in progress"
            className="rounded-xl border border-accent/40 bg-accent-subtle px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-accent-text shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-semibold text-foreground">
                  Assessment in progress
                </p>
                <p className="text-sm text-muted">
                  {activeAttemptSummary.skillName} ({activeAttemptSummary.level}) —{' '}
                  <span className="font-mono tabular-nums">
                    {formatCountdown(activeAttemptSummary.expiresAt, nowMs) || 'Closing shortly'}
                  </span>{' '}
                  remaining
                </p>
              </div>
            </div>
            <Link
              to={`/assessments/attempt/${activeAttemptSummary.attemptId}`}
              className="shrink-0"
            >
              <Button type="button" variant="primary" size="sm">
                <span>Resume attempt</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <span>
            <span className="font-mono tabular-nums font-medium text-foreground">
              {dailyAttemptsUsed}
            </span>{' '}
            of{' '}
            <span className="font-mono tabular-nums font-medium text-foreground">
              {dailyLimit}
            </span>{' '}
            assessments used today
          </span>
          {dailyLimitReached && (
            <span className="text-xs text-warning-foreground">
              Daily limit reached. Come back tomorrow to take another assessment.
            </span>
          )}
        </div>

        {skills.length === 0 ? (
          <EmptyState
            icon={<Award className="h-6 w-6" />}
            title="No skills on your profile yet"
            description="Add the technical or professional skills you want to validate on your profile before starting an assessment."
            action={
              <Link to="/profile?tab=skills">
                <Button type="button" variant="primary">
                  Add skills on your profile
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="rounded-xl border border-border bg-surface divide-y divide-border-subtle">
            {skills.map((skill) => {
              const eligibleLevels = LEVELS.filter(
                (lvl) =>
                  !isLevelVerifiedCovered(skill, lvl) &&
                  !getLevelCooldown(skill, lvl, nowMs),
              );
              const currentLevelCooldown = getLevelCooldown(skill, skill.level, nowMs);
              const isMaxVerified =
                skill.verified && skill.level === 'advanced';
              const actionDisabled =
                Boolean(activeAttemptSummary) ||
                dailyLimitReached ||
                eligibleLevels.length === 0;

              let actionLabel = 'Take assessment';
              if (skill.verified && !isMaxVerified) {
                actionLabel = 'Upgrade level';
              } else if (!skill.verified && skill.bestResult) {
                actionLabel = 'Retake';
              }

              return (
                <div
                  key={skill.key}
                  className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    skillParam && skill.key === skillParam ? 'bg-accent-subtle/40' : ''
                  }`}
                >
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-base font-medium text-foreground truncate">
                        {skill.name}
                      </span>
                      <span className="text-xs capitalize text-muted">
                        {skill.level}
                      </span>
                      {skill.verified && (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Verified by assessment</span>
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      {skill.bestResult && (
                        <span className="font-mono tabular-nums">
                          Best: {skill.bestResult.percent}% ({skill.bestResult.level})
                        </span>
                      )}
                      {isMaxVerified && (
                        <span>Verified at highest level</span>
                      )}
                      {!isMaxVerified && currentLevelCooldown && (
                        <span className="text-warning-foreground font-mono tabular-nums">
                          Retry {skill.level} in {formatCountdown(currentLevelCooldown, nowMs)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    <Button
                      type="button"
                      variant={skill.verified ? 'secondary' : 'primary'}
                      size="sm"
                      disabled={actionDisabled}
                      onClick={() => openStartModal(skill)}
                    >
                      {actionLabel}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  })();

  const historyContent = (() => {
    if (historyStatus === 'loading' && history.length === 0) {
      return (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      );
    }

    if (historyStatus === 'error' && history.length === 0) {
      return (
        <ErrorState
          title="Unable to load history"
          description={historyError || 'Please try again.'}
          onRetry={() => fetchHistory(historyPagination.page || 1).catch(() => {})}
        />
      );
    }

    if (history.length === 0) {
      return (
        <EmptyState
          icon={<Award className="h-6 w-6" />}
          title="No completed assessments yet"
          description="Your submitted attempts, scores, and question explanations will appear here once you complete an assessment."
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleTabChange('skills')}
            >
              Browse your skills
            </Button>
          }
        />
      );
    }

    return (
      <div className="flex flex-col gap-5">
        <div className="rounded-xl border border-border bg-surface divide-y divide-border-subtle overflow-hidden">
          {history.map((item) => (
            <Link
              key={item.attemptId}
              to={`/assessments/attempt/${item.attemptId}/result`}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-raised transition-colors"
            >
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-semibold text-foreground truncate">
                    {item.skillName}
                  </span>
                  <span className="text-xs capitalize text-muted">
                    {item.level}
                  </span>
                  <Badge variant={item.passed ? 'success' : 'danger'}>
                    {item.passed ? 'Passed' : 'Not passed'}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                  <span>{formatDate(item.date)}</span>
                  {item.status === 'expired' && <span>Time expired</span>}
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                <span className="text-sm font-mono tabular-nums font-medium text-foreground">
                  {item.percent}% · {item.score}/{item.total}
                </span>
                <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>

        <Pagination
          page={historyPagination.page}
          totalPages={historyPagination.totalPages}
          onPageChange={(nextPage) => fetchHistory(nextPage).catch(() => {})}
        />
      </div>
    );
  })();

  const selectedLevelBlocked =
    !activeModalSkill ||
    isLevelVerifiedCovered(activeModalSkill, selectedLevel) ||
    Boolean(getLevelCooldown(activeModalSkill, selectedLevel, nowMs));

  const isRetryableAiError =
    startError &&
    (startError.code === 'AI_UNAVAILABLE' ||
      startError.code === 'SERVICE_NOT_CONFIGURED');

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-6 pb-12">
      <PageHeader
        eyebrow="Verification"
        title="Skill Assessments"
        description="Earn a Verified by assessment badge on your profile skills by passing a timed 10-question assessment."
        action={
          <Link to="/profile?tab=skills">
            <Button type="button" variant="secondary" size="sm">
              Manage profile skills
            </Button>
          </Link>
        }
      />

      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        items={[
          { value: 'skills', label: 'Skills', content: skillsContent },
          { value: 'history', label: 'History', content: historyContent },
        ]}
      />

      <Modal
        open={Boolean(activeModalSkill)}
        onClose={closeStartModal}
        title={activeModalSkill ? `Assess ${activeModalSkill.name}` : 'Start assessment'}
        description="Select a proficiency level for this assessment."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={starting}
              onClick={closeStartModal}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={starting}
              disabled={selectedLevelBlocked || starting}
              onClick={handleStartConfirm}
            >
              Start assessment
            </Button>
          </>
        }
      >
        {activeModalSkill && (
          <div className="flex flex-col gap-5">
            {startError && (
              <div
                role="alert"
                className="rounded-md bg-danger-subtle border border-danger/30 p-3.5 text-sm text-danger-text flex flex-col gap-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{startError.message}</span>
                </div>
                {isRetryableAiError && (
                  <div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={starting}
                      onClick={handleStartConfirm}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Retry generation</span>
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2" role="radiogroup" aria-label="Assessment level">
              {LEVELS.map((lvl) => {
                const verifiedCovered = isLevelVerifiedCovered(activeModalSkill, lvl);
                const cooldownIso = getLevelCooldown(activeModalSkill, lvl, nowMs);
                const disabled = verifiedCovered || Boolean(cooldownIso) || starting;
                const isSelected = selectedLevel === lvl;

                let hint = 'Eligible';
                if (verifiedCovered) {
                  hint = `Already verified at ${activeModalSkill.level} level`;
                } else if (cooldownIso) {
                  hint = `Cooldown active · retry in ${formatCountdown(cooldownIso, nowMs)}`;
                }

                return (
                  <button
                    key={lvl}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={disabled}
                    onClick={() => {
                      setSelectedLevelChoice(lvl);
                      setStartError(null);
                    }}
                    className={`w-full text-left rounded-md border px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                      isSelected && !disabled
                        ? 'border-accent bg-accent-subtle text-foreground'
                        : 'border-border bg-surface text-foreground hover:bg-surface-raised'
                    }`}
                  >
                    <span className="text-sm font-medium capitalize">{lvl}</span>
                    <span className="text-xs text-muted font-mono tabular-nums">
                      {hint}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-md bg-surface border border-border-subtle px-4 py-3 text-xs text-muted flex flex-col gap-1">
              <p className="font-medium text-foreground">
                10 questions · 15 minutes · 70% to pass
              </p>
              <p>
                Passing marks this skill as Verified by assessment on your profile. Unanswered questions count as incorrect if time expires.
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
