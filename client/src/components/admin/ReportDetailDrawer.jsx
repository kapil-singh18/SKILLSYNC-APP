import { CheckCircle2, Trash2 } from 'lucide-react';
import {
  OPPORTUNITY_EXPERIENCE_LABELS,
  OPPORTUNITY_STATUS_META,
  OPPORTUNITY_TYPE_LABELS,
  OPPORTUNITY_WORK_MODE_LABELS,
} from '../../api/opportunities';
import {
  Badge,
  Button,
  Drawer,
  ErrorState,
  Skeleton,
  SkeletonText,
} from '../ui';

function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '—';
  }
}

export function ReportDetailDrawer({
  open,
  onClose,
  detail,
  status,
  error,
  onRetry,
  onModerate,
  mutating = false,
}) {
  const opp = detail?.opportunity || null;
  const reports = detail?.reports || [];
  const openCount = reports.filter((r) => r.status === 'open').length;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="right"
      title="Opportunity moderation"
      className="!w-full sm:!w-[30rem] !max-w-[95vw]"
    >
      <div className="p-5 flex flex-col gap-6">
        {status === 'loading' ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <SkeletonText lines={5} />
          </div>
        ) : status === 'error' ? (
          <ErrorState
            title="Could not load report details"
            description={error || 'Unable to inspect this opportunity.'}
            onRetry={onRetry}
          />
        ) : opp ? (
          <>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    OPPORTUNITY_STATUS_META[opp.status]?.variant || 'neutral'
                  }
                >
                  {OPPORTUNITY_STATUS_META[opp.status]?.label || opp.status}
                </Badge>
                <Badge variant="neutral">
                  {OPPORTUNITY_TYPE_LABELS[opp.type] || opp.type}
                </Badge>
                <Badge variant="neutral">
                  {OPPORTUNITY_WORK_MODE_LABELS[opp.workMode] || opp.workMode}
                </Badge>
              </div>
              <h3 className="font-display text-lg font-semibold text-foreground">
                {opp.title}
              </h3>
              <p className="text-xs text-muted">
                {opp.organization || 'Independent mentor post'} ·{' '}
                {OPPORTUNITY_EXPERIENCE_LABELS[opp.experienceLevel] ||
                  opp.experienceLevel}
                {opp.location ? ` · ${opp.location}` : ''}
              </p>
              {opp.poster && (
                <p className="text-xs text-muted">
                  Posted by{' '}
                  <span className="font-medium text-foreground">
                    {opp.poster.name}
                  </span>{' '}
                  ({opp.poster.email})
                  {!opp.poster.isActive ? ' · Suspended' : ''}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-border bg-surface p-3.5 text-sm text-foreground whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
              {opp.description}
            </div>

            {Array.isArray(opp.requiredSkills) &&
              opp.requiredSkills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {opp.requiredSkills.map((skill) => (
                    <Badge key={skill} variant="neutral">
                      {skill}
                    </Badge>
                  ))}
                </div>
              )}

            <div className="flex flex-wrap gap-2">
              {opp.status !== 'removed' && (
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={mutating}
                  onClick={() => onModerate('remove', opp)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Remove opportunity</span>
                </Button>
              )}
              {openCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={mutating}
                  onClick={() => onModerate('dismiss', opp)}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Dismiss open reports ({openCount})</span>
                </Button>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Filed reports ({reports.length})
              </h4>
              {reports.length === 0 ? (
                <p className="text-xs text-muted">
                  No reports have been filed on this opportunity.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {reports.map((report) => (
                    <div
                      key={report.id}
                      className="rounded-md border border-border-subtle bg-surface p-3 flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              report.status === 'open' ? 'warning' : 'neutral'
                            }
                            className="capitalize"
                          >
                            {report.status}
                          </Badge>
                          <span className="text-xs font-semibold text-foreground capitalize">
                            {report.reason}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-muted">
                          {formatDateTime(report.createdAt)}
                        </span>
                      </div>
                      {report.details && (
                        <p className="text-xs text-foreground leading-relaxed">
                          {report.details}
                        </p>
                      )}
                      <p className="text-[11px] text-muted">
                        Reporter: {report.reporter?.name || 'Member'} (
                        {report.reporter?.role || 'user'})
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </Drawer>
  );
}
