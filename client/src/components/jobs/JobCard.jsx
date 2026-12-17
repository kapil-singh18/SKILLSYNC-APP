import { Bookmark, Check, ClipboardList, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  formatJobSalary,
  formatRelativePosted,
  isValidExternalHttpsUrl,
} from '../../api/jobs';
import { Button, Card, CardContent, IconButton } from '../ui';
import { FitRing } from './FitRing';

function formatContractLabel(job) {
  const parts = [];
  if (job?.contractTime === 'full_time') parts.push('Full-time');
  else if (job?.contractTime === 'part_time') parts.push('Part-time');
  if (job?.contractType === 'permanent') parts.push('Permanent');
  else if (job?.contractType === 'contract') parts.push('Contract');
  return parts.join(' · ');
}

export function JobCard({
  job,
  onOpenDetail,
  onToggleSave,
  onTrackJob,
  isSaving = false,
  isTracking = false,
}) {
  const fit = job.fit || {};
  const matched = Array.isArray(fit.matchedSkills) ? fit.matchedSkills : [];
  const missing = Array.isArray(fit.missingSkills) ? fit.missingSkills : [];
  const salaryText = formatJobSalary(job);
  const postedText = formatRelativePosted(job.postedAt);
  const contractLabel = formatContractLabel(job);
  const validUrl = isValidExternalHttpsUrl(job.redirectUrl);

  const metaParts = [
    job.company || 'Company undisclosed',
    job.location || '',
    postedText,
  ].filter(Boolean);

  return (
    <Card variant="interactive" className="flex flex-col justify-between">
      <CardContent className="py-5 flex flex-col gap-3.5 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpenDetail?.(job)}
              className="text-left font-display text-base font-semibold text-foreground hover:text-accent-text transition-colors line-clamp-2 cursor-pointer"
            >
              {job.title}
            </button>
            <p className="text-xs text-muted truncate">
              {metaParts.join(' · ')}
            </p>
          </div>

          <div className="flex items-start gap-2 shrink-0">
            <FitRing
              score={fit.score}
              confidence={fit.confidence}
              size={48}
            />
            <IconButton
              aria-label={job.saved ? 'Remove from saved jobs' : 'Save job'}
              aria-pressed={Boolean(job.saved)}
              disabled={isSaving}
              onClick={() => onToggleSave?.(job)}
              size="sm"
              className={
                job.saved
                  ? 'text-accent-text border-accent/40 bg-accent-subtle'
                  : ''
              }
            >
              <Bookmark
                className="h-4 w-4"
                fill={job.saved ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </IconButton>
          </div>
        </div>

        {(salaryText || contractLabel) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground">
            {salaryText && (
              <span className="font-mono tabular-nums font-medium">
                {salaryText}
              </span>
            )}
            {salaryText && contractLabel && (
              <span className="text-muted" aria-hidden="true">
                ·
              </span>
            )}
            {contractLabel && (
              <span className="text-muted">{contractLabel}</span>
            )}
          </div>
        )}

        {job.snippet && (
          <p className="text-sm text-muted line-clamp-2 leading-relaxed">
            {job.snippet}
          </p>
        )}

        {(matched.length > 0 || missing.length > 0) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-1">
            {matched.length > 0 && (
              <span className="text-success-foreground">
                Matched:{' '}
                <span className="text-foreground font-medium">
                  {matched
                    .slice(0, 3)
                    .map((s) => s.name)
                    .join(', ')}
                  {matched.length > 3 ? ` +${matched.length - 3}` : ''}
                </span>
              </span>
            )}
            {missing.length > 0 && (
              <span className="text-muted">
                Gaps:{' '}
                <span className="text-foreground">
                  {missing
                    .slice(0, 3)
                    .map((s) => s.name)
                    .join(', ')}
                  {missing.length > 3 ? ` +${missing.length - 3}` : ''}
                </span>
              </span>
            )}
          </div>
        )}
      </CardContent>

      <div className="px-6 pb-5 pt-2 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenDetail?.(job)}
          >
            Details &amp; skill gap
          </Button>

          {job.tracked ? (
            <Link
              to="/applications"
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-md text-xs font-medium bg-success-subtle text-success-foreground hover:opacity-90 transition-opacity"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tracked</span>
            </Link>
          ) : (job.savedId || job.jobId || job.id) && onTrackJob ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={isTracking}
              onClick={() => onTrackJob(job)}
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Track</span>
            </Button>
          ) : null}
        </div>

        {validUrl && (
          <a
            href={job.redirectUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-md text-xs font-medium text-accent-text hover:bg-accent-subtle transition-colors"
          >
            <span>Apply on Adzuna</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </Card>
  );
}
