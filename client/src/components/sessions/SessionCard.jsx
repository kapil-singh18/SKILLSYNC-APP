import { useEffect, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquareText,
  UserX,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { SESSION_STATUS_META, downloadSessionIcsApi } from '../../api/sessions';
import { useToastStore } from '../../store/toastStore';
import {
  formatClockTime,
  formatRelativeCountdown,
  formatSessionDateTimeRange,
  isJoinWindowOpen,
} from '../../utils/sessionTime';
import { Avatar, Badge, Button, Card, CardContent } from '../ui';

export function SessionCard({
  session,
  viewerTimezone,
  onOpenConfirm,
  onOpenDecline,
  onOpenCancel,
  onOpenFinalize,
  busy = false,
}) {
  const addToast = useToastStore((s) => s.addToast);
  const [downloadingIcs, setDownloadingIcs] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const isMentor = session.viewerRole === 'mentor';
  const other = isMentor ? session.learner : session.mentor;
  const otherRoleLabel = isMentor ? 'Learner' : 'Mentor';
  const statusMeta = SESSION_STATUS_META[session.status] || {
    label: session.status,
    variant: 'neutral',
  };

  const startsMs = new Date(session.startsAt).getTime();
  const endsMs = new Date(session.endsAt).getTime();
  const isConfirmed = session.status === 'confirmed';
  const isRequested = session.status === 'requested';
  const hasEnded = nowMs >= endsMs;
  const canJoinNow = isConfirmed && isJoinWindowOpen(session.startsAt, session.endsAt, nowMs);

  const otherTz = isMentor ? session.learnerTimezone : session.mentorTimezone;
  const showOtherTzHint =
    otherTz &&
    viewerTimezone &&
    otherTz !== viewerTimezone &&
    ['requested', 'confirmed'].includes(session.status);

  const handleDownloadIcs = async () => {
    setDownloadingIcs(true);
    try {
      await downloadSessionIcsApi(session.id);
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not download calendar invite',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setDownloadingIcs(false);
    }
  };

  return (
    <Card>
      <CardContent className="py-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Avatar
              src={other?.avatar?.url || ''}
              name={other?.name || otherRoleLabel}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-semibold text-foreground break-words">
                  {session.topic}
                </h3>
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              </div>
              <p className="text-sm text-muted mt-0.5">
                {otherRoleLabel}:{' '}
                {other?.id ? (
                  <Link
                    to={`/u/${other.id}`}
                    className="font-medium text-foreground hover:text-accent-text hover:underline"
                  >
                    {other.name}
                  </Link>
                ) : (
                  <span className="font-medium text-foreground">
                    {other?.name || otherRoleLabel}
                  </span>
                )}
              </p>
            </div>
          </div>

          {(isConfirmed || isRequested) && !hasEnded && (
            <span className="text-xs font-medium text-accent-text font-mono tabular-nums shrink-0">
              {formatRelativeCountdown(session.startsAt, nowMs)}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1 text-sm text-foreground">
          <div className="flex items-center gap-2 font-mono text-xs sm:text-sm tabular-nums">
            <Calendar className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
            <span>
              {formatSessionDateTimeRange(
                session.startsAt,
                session.endsAt,
                viewerTimezone,
              )}
            </span>
          </div>
          {showOtherTzHint && (
            <p className="text-xs text-muted pl-6 font-mono tabular-nums">
              {otherRoleLabel}’s time: {formatClockTime(session.startsAt, otherTz, true)}
            </p>
          )}
        </div>

        {session.agenda && (
          <p className="text-sm text-muted leading-relaxed whitespace-pre-line">
            {session.agenda}
          </p>
        )}

        {isConfirmed && (
          <div className="rounded-lg border border-border-subtle bg-surface px-4 py-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <Clock className="h-3.5 w-3.5 text-success-fg" aria-hidden="true" />
                <span>
                  {canJoinNow
                    ? 'Your session room is ready to join.'
                    : 'Confirmed meeting link (Join button activates 15 min before start).'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={downloadingIcs}
                  onClick={handleDownloadIcs}
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Add to calendar (.ics)</span>
                </Button>
                {session.meetingLink && canJoinNow ? (
                  <a
                    href={session.meetingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-accent-foreground text-sm font-medium transition-colors"
                  >
                    <span>Join meeting</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <Button type="button" variant="primary" size="sm" disabled>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Join opens 15m before</span>
                  </Button>
                )}
              </div>
            </div>

            {session.meetingInstructions && (
              <p className="text-xs text-muted leading-relaxed">
                {session.meetingInstructions}
              </p>
            )}
          </div>
        )}

        {session.status === 'completed' && session.mentorNote && (
          <div className="rounded-lg border border-border-subtle bg-surface px-4 py-3 flex items-start gap-2.5">
            <MessageSquareText
              className="h-4 w-4 text-accent-text shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">
                Mentor wrap-up note
              </p>
              <p className="text-sm text-muted mt-0.5 whitespace-pre-line break-words">
                {session.mentorNote}
              </p>
            </div>
          </div>
        )}

        {['cancelled', 'declined'].includes(session.status) && session.cancelReason && (
          <p className="text-xs text-muted">
            Reason: {session.cancelReason}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {isRequested && isMentor && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => onOpenCancel(session)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => onOpenDecline(session)}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>Decline</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={busy || startsMs <= nowMs}
                onClick={() => onOpenConfirm(session)}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Confirm</span>
              </Button>
            </>
          )}

          {isRequested && !isMentor && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => onOpenCancel(session)}
            >
              Cancel request
            </Button>
          )}

          {isConfirmed && !hasEnded && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => onOpenCancel(session)}
            >
              Cancel session
            </Button>
          )}

          {isConfirmed && hasEnded && isMentor && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => onOpenFinalize(session, 'no-show')}
              >
                <UserX className="h-4 w-4" aria-hidden="true" />
                <span>No-show</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => onOpenFinalize(session, 'complete')}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Mark completed</span>
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
