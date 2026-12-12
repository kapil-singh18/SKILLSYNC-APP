import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
} from 'lucide-react';
import {
  Button,
  ErrorState,
  Modal,
  Skeleton,
  SkeletonText,
} from '../components/ui';
import { useAssessmentStore } from '../store/assessmentStore';
import { useToastStore } from '../store/toastStore';

function formatTimer(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function AssessmentAttemptPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const currentAttempt = useAssessmentStore((s) => s.currentAttempt);
  const clockOffsetMs = useAssessmentStore((s) => s.clockOffsetMs);
  const answersMap = useAssessmentStore((s) => s.answersMap);
  const saveState = useAssessmentStore((s) => s.saveState);
  const attemptStatus = useAssessmentStore((s) => s.attemptStatus);
  const attemptError = useAssessmentStore((s) => s.attemptError);
  const submitting = useAssessmentStore((s) => s.submitting);

  const resume = useAssessmentStore((s) => s.resume);
  const setAnswer = useAssessmentStore((s) => s.setAnswer);
  const submit = useAssessmentStore((s) => s.submit);
  const flushPendingSave = useAssessmentStore((s) => s.flushPendingSave);
  const addToast = useToastStore((s) => s.addToast);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    autoSubmittedRef.current = false;
    if (!id) return undefined;
    resume(id)
      .then((res) => {
        if (res?.finalized) {
          navigate(`/assessments/attempt/${id}/result`, { replace: true });
        }
      })
      .catch(() => {});

    return () => {
      flushPendingSave();
    };
  }, [id, resume, flushPendingSave, navigate]);

  const handleConfirmSubmit = useCallback(async () => {
    if (!id || submitting) return;
    try {
      await submit(id);
      setConfirmOpen(false);
      navigate(`/assessments/attempt/${id}/result`, { replace: true });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Submission failed',
        description: err.message || 'Please try submitting again.',
      });
    }
  }, [id, submitting, submit, navigate, addToast]);

  // Synchronized countdown timer + automatic expiry submission
  useEffect(() => {
    if (!currentAttempt || currentAttempt.status !== 'in_progress') {
      return undefined;
    }
    const expiresAtMs = new Date(currentAttempt.expiresAt).getTime();

    const timer = setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      const remaining = expiresAtMs - (currentNow + clockOffsetMs);
      if (remaining <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        clearInterval(timer);
        submit(currentAttempt.attemptId)
          .then(() => {
            navigate(`/assessments/attempt/${currentAttempt.attemptId}/result`, {
              replace: true,
            });
          })
          .catch(() => {
            autoSubmittedRef.current = false;
          });
      }
    }, 500);

    return () => clearInterval(timer);
  }, [currentAttempt, clockOffsetMs, submit, navigate]);

  // Warn before closing tab while exam is active
  useEffect(() => {
    if (!currentAttempt || currentAttempt.status !== 'in_progress' || submitting) {
      return undefined;
    }
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentAttempt, submitting]);

  // Keyboard shortcuts: 1-4 selects option, ArrowLeft/ArrowRight navigates
  useEffect(() => {
    if (!currentAttempt || currentAttempt.status !== 'in_progress' || confirmOpen) {
      return undefined;
    }

    const total = currentAttempt.questions?.length || 0;
    const handleKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (event.key >= '1' && event.key <= '4') {
        const optionIdx = Number(event.key) - 1;
        setAnswer(currentIndex, optionIdx);
        return;
      }
      if (event.key === 'ArrowRight') {
        setCurrentIndex((prev) => Math.min(total - 1, prev + 1));
      } else if (event.key === 'ArrowLeft') {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentAttempt, currentIndex, confirmOpen, setAnswer]);

  if (attemptStatus === 'loading' && !currentAttempt) {
    return (
      <div className="mx-auto max-w-3xl flex flex-col gap-6">
        <Skeleton className="h-14 w-full" />
        <SkeletonText lines={6} />
      </div>
    );
  }

  if (attemptStatus === 'error' || !currentAttempt) {
    return (
      <div className="mx-auto max-w-2xl py-8 flex flex-col gap-4">
        <ErrorState
          title="Unable to load assessment"
          description={attemptError || 'This attempt could not be opened.'}
          onRetry={() => resume(id).catch(() => {})}
        />
        <div className="flex justify-center">
          <Link to="/assessments">
            <Button type="button" variant="ghost">
              Back to assessments
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const questions = currentAttempt.questions || [];
  const safeIndex = Math.min(Math.max(0, currentIndex), Math.max(0, questions.length - 1));
  const activeQuestion = questions[safeIndex];
  const selectedOption = answersMap[safeIndex];

  const expiresAtMs = new Date(currentAttempt.expiresAt).getTime();
  const remainingMs = Math.max(0, expiresAtMs - (nowMs + clockOffsetMs));

  const unansweredIndices = questions
    .map((_, idx) => (answersMap[idx] === undefined ? idx + 1 : null))
    .filter((num) => num !== null);

  const answeredCount = questions.length - unansweredIndices.length;

  const timerColor =
    remainingMs <= 30 * 1000
      ? 'text-danger-text'
      : remainingMs <= 2 * 60 * 1000
        ? 'text-warning-foreground'
        : 'text-foreground';

  const saveLabel =
    saveState === 'saving'
      ? 'Saving...'
      : saveState === 'saved'
        ? 'Saved'
        : saveState === 'error'
          ? 'Autosave failed — answers will still submit'
          : 'Select an option (keys 1–4)';

  return (
    <div className="mx-auto max-w-3xl flex flex-col gap-6 pb-12">
      {/* Top sticky assessment bar */}
      <div className="rounded-xl border border-border bg-surface px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h1 className="font-display text-lg font-semibold text-foreground truncate">
            {currentAttempt.skillName}
          </h1>
          <p className="text-xs text-muted capitalize">
            {currentAttempt.level} ·{' '}
            <span className="font-mono tabular-nums">
              {answeredCount}/{questions.length} answered
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 font-mono tabular-nums text-base font-semibold ${timerColor}`}
            aria-label="Time remaining"
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>{formatTimer(remainingMs)}</span>
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={submitting}
            onClick={() => setConfirmOpen(true)}
          >
            Submit assessment
          </Button>
        </div>
      </div>

      {/* Question navigator */}
      <nav aria-label="Question navigator" className="grid grid-cols-5 sm:grid-cols-10 gap-2">
        {questions.map((_, idx) => {
          const isCurrent = idx === safeIndex;
          const isAnswered = answersMap[idx] !== undefined;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              aria-label={`Question ${idx + 1}${isAnswered ? ', answered' : ', unanswered'}`}
              aria-current={isCurrent ? 'step' : undefined}
              className={`min-h-[44px] rounded-md border text-sm font-mono tabular-nums transition-colors cursor-pointer ${
                isCurrent
                  ? 'border-accent bg-accent-subtle text-accent-text font-semibold'
                  : isAnswered
                    ? 'border-border bg-surface-raised text-foreground font-medium'
                    : 'border-border-subtle bg-surface text-muted hover:text-foreground'
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </nav>

      {/* Active question panel */}
      {activeQuestion && (
        <div className="rounded-xl border border-border bg-surface p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span className="font-mono tabular-nums font-medium text-foreground">
              Question {safeIndex + 1} of {questions.length}
            </span>
            <span>{saveLabel}</span>
          </div>

          <h2 className="font-display text-lg sm:text-xl font-medium text-foreground leading-snug">
            {activeQuestion.text}
          </h2>

          <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={`Options for question ${safeIndex + 1}`}>
            {activeQuestion.options.map((optionText, optionIdx) => {
              const isSelected = selectedOption === optionIdx;
              return (
                <button
                  key={optionIdx}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={submitting}
                  onClick={() => setAnswer(safeIndex, optionIdx)}
                  className={`w-full min-h-[52px] rounded-lg border px-4 py-3 text-left flex items-start gap-3 transition-colors cursor-pointer disabled:opacity-60 ${
                    isSelected
                      ? 'border-accent bg-accent-subtle text-foreground'
                      : 'border-border bg-surface-raised text-foreground hover:border-accent/60'
                  }`}
                >
                  <span
                    className={`mt-0.5 h-6 w-6 rounded-sm border text-xs font-mono tabular-nums flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'border-accent bg-accent text-accent-foreground font-semibold'
                        : 'border-border bg-surface text-muted'
                    }`}
                    aria-hidden="true"
                  >
                    {isSelected ? <Check className="h-3.5 w-3.5" /> : optionIdx + 1}
                  </span>
                  <span className="text-sm sm:text-base leading-relaxed">
                    {optionText}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-border-subtle flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={safeIndex === 0 || submitting}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Previous</span>
            </Button>

            {safeIndex < questions.length - 1 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() =>
                  setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))
                }
              >
                <span>Next</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={submitting}
                onClick={() => setConfirmOpen(true)}
              >
                Submit assessment
              </Button>
            )}
          </div>
        </div>
      )}

      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!submitting) setConfirmOpen(false);
        }}
        title="Submit assessment?"
        description="Once submitted, your answers are graded immediately and cannot be changed."
        size="sm"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Keep reviewing
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={submitting}
              onClick={handleConfirmSubmit}
            >
              Confirm submission
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-muted">
            Answered{' '}
            <span className="font-mono tabular-nums font-medium text-foreground">
              {answeredCount} of {questions.length}
            </span>{' '}
            questions.
          </p>
          {unansweredIndices.length > 0 && (
            <div className="rounded-md bg-warning-subtle border border-warning/30 p-3 text-xs text-warning-foreground flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Unanswered questions:{' '}
                <span className="font-mono tabular-nums font-semibold">
                  {unansweredIndices.join(', ')}
                </span>
                . Unanswered questions are marked incorrect.
              </span>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
