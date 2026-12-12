import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Flag,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  ErrorState,
  Modal,
  PageHeader,
  Skeleton,
  SkeletonText,
  Textarea,
} from '../components/ui';
import { useAssessmentStore } from '../store/assessmentStore';
import { useToastStore } from '../store/toastStore';

function ScoreRing({ percent = 0, passed = false }) {
  const size = 112;
  const strokeWidth = 9;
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
          stroke={passed ? 'var(--color-success)' : 'var(--color-danger)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-xl font-semibold tabular-nums text-foreground">
          {clamped}%
        </span>
      </div>
    </div>
  );
}

export default function AssessmentResultPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const result = useAssessmentStore((s) => s.result);
  const resultStatus = useAssessmentStore((s) => s.resultStatus);
  const resultError = useAssessmentStore((s) => s.resultError);
  const fetchResult = useAssessmentStore((s) => s.fetchResult);
  const reportQuestion = useAssessmentStore((s) => s.reportQuestion);
  const addToast = useToastStore((s) => s.addToast);

  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [reportError, setReportError] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetchResult(id)
      .then((res) => {
        if (res?.inProgress) {
          navigate(`/assessments/attempt/${id}`, { replace: true });
        }
      })
      .catch(() => {});
  }, [id, fetchResult, navigate]);

  const openReportModal = (item) => {
    setReportTarget(item);
    setReportReason('');
    setReportError('');
  };

  const handleReportSubmit = async (event) => {
    event.preventDefault();
    if (!reportTarget) return;
    const trimmed = reportReason.trim();
    if (trimmed.length < 5) {
      setReportError('Please describe the issue in at least 5 characters.');
      return;
    }

    setReporting(true);
    setReportError('');
    try {
      await reportQuestion(reportTarget.questionId, trimmed);
      setReportTarget(null);
      setReportReason('');
      addToast({
        variant: 'success',
        title: 'Question reported',
        description: 'Thank you for flagging this question for quality review.',
      });
    } catch (err) {
      setReportError(err.message || 'Could not submit report.');
    } finally {
      setReporting(false);
    }
  };

  if (resultStatus === 'loading' && (!result || result.attemptId !== id)) {
    return (
      <div className="mx-auto max-w-4xl flex flex-col gap-6">
        <Skeleton className="h-14 w-full" />
        <SkeletonText lines={6} />
      </div>
    );
  }

  if (resultStatus === 'error' || !result || result.attemptId !== id) {
    return (
      <div className="mx-auto max-w-2xl py-8 flex flex-col gap-4">
        <ErrorState
          title="Unable to load results"
          description={resultError || 'Could not find this assessment result.'}
          onRetry={() => fetchResult(id).catch(() => {})}
        />
        <div className="flex justify-center">
          <Link to="/assessments">
            <Button type="button" variant="secondary">
              Back to assessments
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const reviewItems = Array.isArray(result.review) ? result.review : [];

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-6 pb-12">
      <PageHeader
        eyebrow="Assessment result"
        title={result.skillName}
        description={`Completed at ${result.level} level${result.status === 'expired' ? ' · Time expired (saved answers graded)' : ''}.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/profile?tab=skills">
              <Button type="button" variant="secondary" size="sm">
                Back to profile
              </Button>
            </Link>
            <Link to="/assessments">
              <Button type="button" variant="primary" size="sm">
                Back to assessments
              </Button>
            </Link>
          </div>
        }
      />

      {/* Summary banner */}
      <div className="rounded-xl border border-border bg-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <ScoreRing percent={result.percent} passed={result.passed} />
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant={result.passed ? 'success' : 'danger'}>
                {result.passed ? 'Passed' : 'Not passed'}
              </Badge>
              <span className="text-sm font-mono tabular-nums font-medium text-foreground">
                {result.score} / {result.total} correct
              </span>
            </div>
            <p className="text-sm text-muted">
              {result.passed
                ? `You met the 70% passing threshold for ${result.skillName} (${result.level}).`
                : 'A score of 70% is required to pass. You can retry this level after the 24-hour cooldown.'}
            </p>
          </div>
        </div>
      </div>

      {result.passed && (
        <div
          role="status"
          className="rounded-xl border border-success/40 bg-success-subtle px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-success-foreground shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-semibold text-foreground">
                Skill verified
              </p>
              <p className="text-sm text-muted">
                {result.skillName} is now marked <span className="font-medium text-foreground">Verified by assessment</span> on your profile.
              </p>
            </div>
          </div>
          <Link to="/profile?tab=skills" className="shrink-0">
            <Button type="button" variant="secondary" size="sm">
              View on profile
            </Button>
          </Link>
        </div>
      )}

      {/* Question-by-question review */}
      <section aria-label="Question review" className="flex flex-col gap-4">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Question breakdown
        </h2>

        <div className="rounded-xl border border-border bg-surface divide-y divide-border-subtle">
          {reviewItems.map((item) => (
            <div key={item.questionId} className="p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-mono tabular-nums text-muted">
                    Question {item.index + 1}
                  </span>
                  <Badge variant={item.isCorrect ? 'success' : 'danger'}>
                    {item.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Correct</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {item.selectedDisplayIndex === null ? 'Unanswered' : 'Incorrect'}
                        </span>
                      </>
                    )}
                  </Badge>
                </div>

                {item.reported ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reported</span>
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => openReportModal(item)}
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Report question</span>
                  </Button>
                )}
              </div>

              <p className="text-base font-medium text-foreground leading-snug">
                {item.text}
              </p>

              <div className="flex flex-col gap-2">
                {item.options.map((optText, optIdx) => {
                  const isCorrectOpt = optIdx === item.correctDisplayIndex;
                  const isUserChoice = optIdx === item.selectedDisplayIndex;

                  let rowClass = 'border-border-subtle bg-surface-raised text-muted';
                  if (isCorrectOpt) {
                    rowClass = 'border-success/50 bg-success-subtle text-foreground';
                  } else if (isUserChoice && !isCorrectOpt) {
                    rowClass = 'border-danger/50 bg-danger-subtle text-foreground';
                  }

                  return (
                    <div
                      key={optIdx}
                      className={`rounded-md border px-3.5 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2 ${rowClass}`}
                    >
                      <span className="flex items-start gap-2 min-w-0">
                        {isCorrectOpt ? (
                          <CheckCircle2
                            className="h-4 w-4 text-success-foreground shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : isUserChoice ? (
                          <XCircle
                            className="h-4 w-4 text-danger-text shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <span className="w-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>{optText}</span>
                      </span>

                      <span className="text-xs font-medium shrink-0">
                        {isCorrectOpt && isUserChoice
                          ? 'Your answer · Correct'
                          : isCorrectOpt
                            ? 'Correct answer'
                            : isUserChoice
                              ? 'Your answer'
                              : ''}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-md bg-surface-raised border border-border-subtle px-4 py-3 text-sm text-muted leading-relaxed">
                <span className="font-medium text-foreground">Explanation: </span>
                {item.explanation}
              </div>
            </div>
          ))}
        </div>
      </section>

      <Modal
        open={Boolean(reportTarget)}
        onClose={() => {
          if (!reporting) setReportTarget(null);
        }}
        title="Report question"
        description="Flag inaccurate, ambiguous, or broken questions so they can be removed from future assessments."
        size="sm"
      >
        <form onSubmit={handleReportSubmit} className="flex flex-col gap-4">
          <Textarea
            label="What is wrong with this question?"
            placeholder="e.g. Multiple options are correct, or the explanation contradicts the marked answer."
            rows={4}
            maxLength={300}
            value={reportReason}
            error={reportError}
            hint={`${reportReason.length}/300 characters (minimum 5)`}
            disabled={reporting}
            onChange={(e) => {
              setReportReason(e.target.value);
              if (reportError) setReportError('');
            }}
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={reporting}
              onClick={() => setReportTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={reporting}>
              Submit report
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
