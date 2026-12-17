import {
  AlertCircle,
  Award,
  Bookmark,
  Check,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Map as MapIcon,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  formatJobSalary,
  formatRelativePosted,
  isValidExternalHttpsUrl,
} from '../../api/jobs';
import { Badge, Button, Drawer, SkeletonText, Spinner } from '../ui';
import { FitRing } from './FitRing';

export function JobDrawer({
  open,
  job,
  detailStatus,
  detailError,
  explanation,
  isExplaining = false,
  explainError = null,
  isSaving = false,
  isTracking = false,
  onClose,
  onToggleSave,
  onTrackJob,
  onExplainFit,
}) {
  const fit = job?.fit || {};
  const matched = Array.isArray(fit.matchedSkills) ? fit.matchedSkills : [];
  const missing = Array.isArray(fit.missingSkills) ? fit.missingSkills : [];
  const unverifiedMatched = Array.isArray(fit.unverifiedMatchedSkills)
    ? fit.unverifiedMatchedSkills.filter((s) => s.inProfile)
    : [];

  const salaryText = formatJobSalary(job);
  const postedText = formatRelativePosted(job?.postedAt);
  const validApplyUrl = isValidExternalHttpsUrl(job?.redirectUrl);
  const liveExpired = Boolean(job?.liveExpired);

  const missingSkillNames = missing.map((s) => s.name).slice(0, 4);
  const roadmapGoalText =
    explanation?.suggestedGoal ||
    (missingSkillNames.length > 0
      ? `Learn ${missingSkillNames.join(', ')} for ${job?.title || 'this role'}`
      : `Advance skills for ${job?.title || 'this role'}`);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="right"
      title="Job details"
      className="!w-full sm:!w-[540px] !max-w-[95vw]"
    >
      {!job ? null : (
        <div className="p-6 flex flex-col gap-6">
          {detailStatus === 'loading' && (
            <div className="flex items-center gap-2 text-xs text-muted">
              <Spinner size="sm" label="Refreshing listing details" />
              <span>Checking latest listing details...</span>
            </div>
          )}

          {detailError && detailStatus === 'error' && (
            <div
              role="alert"
              className="rounded-md bg-danger-subtle border border-danger/30 px-3.5 py-3 text-sm text-danger-text flex items-start gap-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{detailError.message}</span>
            </div>
          )}

          {/* Header & Fit score */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1 min-w-0">
              <h2 className="font-display text-xl font-semibold text-foreground leading-snug">
                {job.title}
              </h2>
              <p className="text-sm text-muted">
                {[job.company || 'Company undisclosed', job.location, postedText]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted pt-1">
                {salaryText && (
                  <span className="font-mono tabular-nums font-medium text-foreground">
                    {salaryText}
                  </span>
                )}
                {job.category && <span>{job.category}</span>}
                {job.contractTime && (
                  <span className="capitalize">
                    {job.contractTime.replace(/_/g, '-')}
                  </span>
                )}
                {job.contractType && (
                  <span className="capitalize">{job.contractType}</span>
                )}
              </div>
            </div>

            <FitRing
              score={fit.score}
              confidence={fit.confidence}
              size={60}
            />
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3">
            {validApplyUrl && (
              <a
                href={job.redirectUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-md text-sm font-medium bg-accent text-accent-foreground hover:bg-accent-hover transition-colors"
              >
                <span>Apply on Adzuna</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSaving}
              onClick={() => onToggleSave?.(job)}
            >
              <Bookmark
                className="h-4 w-4"
                fill={job.saved ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              <span>{job.saved ? 'Saved' : 'Save job'}</span>
            </Button>

            {job.tracked ? (
              <Link to="/applications">
                <Button type="button" variant="secondary" size="md">
                  <Check className="h-4 w-4 text-success-foreground" aria-hidden="true" />
                  <span>Tracked</span>
                </Button>
              </Link>
            ) : (job.savedId || job.jobId || job.id) && onTrackJob ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                loading={isTracking}
                onClick={() => onTrackJob(job)}
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                <span>Track this application</span>
              </Button>
            ) : null}
          </div>

          {liveExpired && (
            <p className="text-xs text-muted rounded-md border border-border-subtle bg-surface px-3 py-2">
              Showing your saved job snapshot. The 3-day live listing cache has expired, so use Apply on Adzuna to check live availability.
            </p>
          )}

          {/* Description preview */}
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              Role preview
            </h3>
            {job.snippet ? (
              <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">
                {job.snippet}
              </p>
            ) : (
              <p className="text-sm text-muted">No preview text provided.</p>
            )}
            <p className="text-xs text-muted">
              Showing Adzuna job preview snippet; extracted skills reflect terms visible in this preview. Open the full listing on Adzuna for complete requirements.
            </p>
          </section>

          {/* Deterministic Fit Breakdown */}
          <section className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Fit breakdown
              </h3>
              {fit.needsProfile && (
                <Link
                  to="/profile?tab=skills"
                  className="text-xs font-medium text-accent-text hover:underline"
                >
                  Add skills to score
                </Link>
              )}
            </div>

            {!fit.needsProfile && typeof fit.score === 'number' && (
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-md bg-surface-raised border border-border-subtle px-2.5 py-2">
                  <p className="text-xs text-muted">Skills</p>
                  <p className="text-sm font-mono tabular-nums font-semibold text-foreground">
                    {fit.breakdown?.skills ?? 0}/70
                  </p>
                </div>
                <div className="rounded-md bg-surface-raised border border-border-subtle px-2.5 py-2">
                  <p className="text-xs text-muted">Title &amp; role</p>
                  <p className="text-sm font-mono tabular-nums font-semibold text-foreground">
                    {fit.breakdown?.titleRole ?? 0}/20
                  </p>
                </div>
                <div className="rounded-md bg-surface-raised border border-border-subtle px-2.5 py-2">
                  <p className="text-xs text-muted">Level</p>
                  <p className="text-sm font-mono tabular-nums font-semibold text-foreground">
                    {fit.breakdown?.levelFit ?? 0}/10
                  </p>
                </div>
              </div>
            )}

            {Array.isArray(fit.reasons) && fit.reasons.length > 0 && (
              <ul className="flex flex-col gap-1.5 text-xs text-muted list-disc pl-4">
                {fit.reasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            )}

            {matched.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-foreground">
                  Matched skills ({matched.length})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {matched.map((skill) => (
                    <Badge
                      key={skill.key}
                      variant={skill.verified ? 'success' : 'accent'}
                    >
                      {skill.verified && (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{skill.name}</span>
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {missing.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-foreground">
                  Missing skills ({missing.length})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {missing.map((skill) => (
                    <Badge key={skill.key} variant="neutral">
                      {skill.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Skill-gap bridges to Roadmaps & Assessments */}
            {(missing.length > 0 || unverifiedMatched.length > 0) && (
              <div className="pt-3 border-t border-border-subtle flex flex-col gap-2.5">
                {missing.length > 0 && (
                  <Link
                    to={`/roadmaps?goal=${encodeURIComponent(roadmapGoalText.slice(0, 120))}`}
                  >
                    <Button type="button" variant="secondary" size="sm" className="w-full justify-center">
                      <MapIcon className="h-4 w-4" aria-hidden="true" />
                      <span>Create roadmap for missing skills</span>
                    </Button>
                  </Link>
                )}

                {unverifiedMatched.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-muted">
                      Verify matched skills with an assessment:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {unverifiedMatched.slice(0, 4).map((skill) => (
                        <Link
                          key={skill.key}
                          to={`/assessments?skill=${encodeURIComponent(skill.key)}`}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-text hover:underline py-1"
                        >
                          <Award className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Take {skill.name} assessment</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* On-Demand AI Fit Explanation */}
          <section className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-foreground">
                  Fit coaching
                </h3>
              </div>
              {explanation && (
                <Badge variant={explanation.insightSource === 'ai' ? 'accent' : 'neutral'}>
                  {explanation.insightSource === 'ai' ? 'AI-written' : 'Summary'}
                </Badge>
              )}
            </div>

            {explainError && (
              <div
                role="alert"
                className="rounded-md bg-danger-subtle border border-danger/30 px-3 py-2 text-xs text-danger-text"
              >
                {explainError.message}
              </div>
            )}

            {isExplaining ? (
              <div className="py-2">
                <SkeletonText lines={3} />
              </div>
            ) : explanation ? (
              <div className="flex flex-col gap-3 text-sm">
                <p className="text-foreground leading-relaxed">
                  {explanation.summary}
                </p>

                {Array.isArray(explanation.whyItFits) &&
                  explanation.whyItFits.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-foreground">
                        Why it fits
                      </span>
                      <ul className="list-disc pl-4 text-xs text-muted flex flex-col gap-1">
                        {explanation.whyItFits.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(explanation.gapAdvice) &&
                  explanation.gapAdvice.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-foreground">
                        Closing the gaps
                      </span>
                      <ul className="list-disc pl-4 text-xs text-muted flex flex-col gap-1">
                        {explanation.gapAdvice.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-xs text-muted">
                  Generate a tailored summary explaining how your current skills match this preview and what to prioritize next.
                </p>
                {!liveExpired && (
                  <div>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={isExplaining}
                      onClick={() => onExplainFit?.(job)}
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>Analyze fit with AI</span>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </section>

          <footer className="pt-2 border-t border-border-subtle flex items-center justify-between text-xs text-muted">
            <a
              href="https://www.adzuna.com"
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="hover:text-foreground hover:underline inline-flex items-center gap-1"
            >
              <span>Jobs by Adzuna</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </footer>
        </div>
      )}
    </Drawer>
  );
}
