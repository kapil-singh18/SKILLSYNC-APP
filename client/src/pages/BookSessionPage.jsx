import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Clock, Globe } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  SESSION_ERROR_MESSAGES,
  getMentorSlotsApi,
} from '../api/sessions';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
  Textarea,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useSessionStore } from '../store/sessionStore';
import { useToastStore } from '../store/toastStore';
import {
  formatClockTime,
  formatDateKeyLabel,
  formatSessionDateTimeRange,
  getDateKeyInTimezone,
  resolveViewerTimezone,
} from '../utils/sessionTime';

export default function BookSessionPage() {
  const { mentorId } = useParams();
  const navigate = useNavigate();
  const authUser = useAuthStore((s) => s.user);
  const bookSession = useSessionStore((s) => s.bookSession);
  const addToast = useToastStore((s) => s.addToast);

  const viewerTimezone = resolveViewerTimezone(authUser?.profile?.timezone);

  const [slotData, setSlotData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [selectedDateKey, setSelectedDateKey] = useState('');
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [topic, setTopic] = useState('');
  const [agenda, setAgenda] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [reloadNonce, setReloadNonce] = useState(0);

  const triggerReload = useCallback(() => {
    setStatus('loading');
    setLoadError('');
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getMentorSlotsApi(mentorId)
      .then((data) => {
        if (cancelled) return;
        setSlotData(data);
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          SESSION_ERROR_MESSAGES[err?.code] ||
          err?.message ||
          'Unable to load booking slots.';
        setLoadError(msg);
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [mentorId, reloadNonce]);

  const viewerDays = useMemo(() => {
    if (!slotData?.days) return [];
    const byViewerDate = new Map();

    for (const day of slotData.days) {
      for (const slot of day.slots || []) {
        const key = getDateKeyInTimezone(slot.startsAt, viewerTimezone);
        if (!byViewerDate.has(key)) {
          byViewerDate.set(key, []);
        }
        byViewerDate.get(key).push(slot);
      }
    }

    return Array.from(byViewerDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, slots]) => ({
        dateKey,
        label: formatDateKeyLabel(dateKey, viewerTimezone),
        slots: slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      }));
  }, [slotData, viewerTimezone]);

  const activeDateKey = useMemo(() => {
    if (
      selectedDateKey &&
      viewerDays.some((d) => d.dateKey === selectedDateKey)
    ) {
      return selectedDateKey;
    }
    return viewerDays[0]?.dateKey || '';
  }, [selectedDateKey, viewerDays]);

  const activeDaySlots = useMemo(() => {
    return viewerDays.find((d) => d.dateKey === activeDateKey)?.slots || [];
  }, [viewerDays, activeDateKey]);

  const mentorTimezone = slotData?.mentorTimezone || '';
  const showMentorTzHint =
    Boolean(mentorTimezone) && mentorTimezone !== viewerTimezone;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!selectedSlot) return;

    const cleanTopic = topic.trim();
    if (cleanTopic.length < 3) {
      setSubmitError('Topic must be at least 3 characters.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      await bookSession({
        mentorId,
        startsAt: selectedSlot.startsAt,
        topic: cleanTopic,
        agenda: agenda.trim(),
      });
      addToast({
        variant: 'success',
        title: 'Session requested',
        description: 'Your mentor has been notified and will review your request.',
      });
      navigate('/sessions?tab=requests');
    } catch (err) {
      const code = err?.code;
      const friendly =
        SESSION_ERROR_MESSAGES[code] ||
        err?.message ||
        'Could not submit booking request.';
      setSubmitError(friendly);

      if (code === 'SLOT_TAKEN' || code === 'SLOT_UNAVAILABLE') {
        setSelectedSlot(null);
        triggerReload();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-6">
      <div>
        <Link
          to={mentorId ? `/u/${mentorId}` : '/network'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to mentor profile</span>
        </Link>
      </div>

      <PageHeader
        eyebrow="1-on-1 Mentoring"
        title={
          slotData?.mentor?.name
            ? `Book a session with ${slotData.mentor.name}`
            : 'Book a mentoring session'
        }
        description="Choose an open slot in your local timezone and describe what you want to work on."
      />

      {status === 'loading' ? (
        <Card>
          <CardContent className="py-6 flex flex-col gap-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-36 w-full" />
          </CardContent>
        </Card>
      ) : status === 'error' ? (
        <ErrorState
          title="Unable to load availability"
          description={loadError}
          onRetry={triggerReload}
        />
      ) : (
        <>
          <Card>
            <CardContent className="py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={slotData?.mentor?.avatar?.url || ''}
                  name={slotData?.mentor?.name || 'Mentor'}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="font-display font-semibold text-foreground truncate">
                    {slotData?.mentor?.name}
                  </p>
                  {slotData?.mentor?.headline && (
                    <p className="text-xs text-muted truncate">
                      {slotData.mentor.headline}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <Badge variant="neutral" className="font-mono tabular-nums">
                  <Clock className="h-3 w-3 mr-1" aria-hidden="true" />
                  {slotData?.settings?.sessionMinutes || 30} min
                </Badge>
                <Badge variant="accent">
                  <Globe className="h-3 w-3 mr-1" aria-hidden="true" />
                  Times shown in {viewerTimezone}
                </Badge>
              </div>
            </CardContent>
          </Card>

          {viewerDays.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-6 w-6" />}
              title="No open slots right now"
              description={`${slotData?.mentor?.name || 'This mentor'} has no open time slots in the next ${slotData?.settings?.maxDaysAhead || 14} days. Check back later or send them a message.`}
              action={
                <Link to="/network">
                  <Button type="button" variant="secondary" size="sm">
                    Back to Network
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="text-base">1. Select a date and time</CardTitle>
                  <CardDescription>
                    Minimum {slotData?.settings?.minNoticeHours || 12} hours notice required.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pb-6 flex flex-col gap-5">
                  <div
                    role="tablist"
                    aria-label="Available dates"
                    className="flex gap-2 overflow-x-auto pb-1"
                  >
                    {viewerDays.map((day) => {
                      const isSelected = day.dateKey === activeDateKey;
                      return (
                        <button
                          key={day.dateKey}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => {
                            setSelectedDateKey(day.dateKey);
                            setSelectedSlot(null);
                          }}
                          className={`min-h-[44px] px-3.5 py-2 rounded-md border text-left shrink-0 transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-accent bg-accent-subtle text-accent-text font-semibold'
                              : 'border-border bg-surface hover:bg-surface-raised text-foreground'
                          }`}
                        >
                          <div className="text-xs font-medium whitespace-nowrap">
                            {day.label}
                          </div>
                          <div className="text-[11px] text-muted font-mono tabular-nums mt-0.5">
                            {day.slots.length}{' '}
                            {day.slots.length === 1 ? 'slot' : 'slots'}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <fieldset className="flex flex-col gap-2">
                    <legend className="text-xs font-medium text-muted mb-1">
                      Open times for{' '}
                      {formatDateKeyLabel(activeDateKey, viewerTimezone)}
                    </legend>
                    <div
                      role="radiogroup"
                      aria-label="Available time slots"
                      className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
                    >
                      {activeDaySlots.map((slot) => {
                        const checked =
                          selectedSlot?.startsAt === slot.startsAt;
                        return (
                          <label
                            key={slot.startsAt}
                            className={`min-h-[48px] px-3 py-2 rounded-md border flex flex-col justify-center transition-colors cursor-pointer focus-within:ring-2 focus-within:ring-accent ${
                              checked
                                ? 'border-accent bg-accent-subtle text-accent-text'
                                : 'border-border bg-surface-raised hover:border-accent/50 text-foreground'
                            }`}
                          >
                            <input
                              type="radio"
                              name="sessionSlot"
                              value={slot.startsAt}
                              checked={checked}
                              onChange={() => {
                                setSelectedSlot(slot);
                                setSubmitError('');
                              }}
                              className="sr-only"
                            />
                            <span className="text-sm font-mono font-medium tabular-nums">
                              {formatClockTime(
                                slot.startsAt,
                                viewerTimezone,
                                true,
                              )}
                            </span>
                            {showMentorTzHint && (
                              <span className="text-[11px] text-muted font-mono tabular-nums mt-0.5">
                                Mentor:{' '}
                                {formatClockTime(
                                  slot.startsAt,
                                  mentorTimezone,
                                  true,
                                )}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="text-base">2. Session details</CardTitle>
                  <CardDescription>
                    Share what you want to cover so your mentor can prepare.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pb-6">
                  <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <div className="rounded-md border border-border-subtle bg-surface px-3.5 py-2.5 text-xs">
                      {selectedSlot ? (
                        <div className="flex flex-col gap-1">
                          <span className="font-semibold text-foreground">
                            Selected time
                          </span>
                          <span className="font-mono text-foreground tabular-nums">
                            {formatSessionDateTimeRange(
                              selectedSlot.startsAt,
                              selectedSlot.endsAt,
                              viewerTimezone,
                            )}
                          </span>
                          {showMentorTzHint && (
                            <span className="text-muted font-mono tabular-nums">
                              Mentor’s time:{' '}
                              {formatClockTime(
                                selectedSlot.startsAt,
                                mentorTimezone,
                                true,
                              )}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted">
                          Select a time slot on the left to continue.
                        </span>
                      )}
                    </div>

                    <Input
                      label="Topic"
                      placeholder="e.g. Portfolio & Node.js architecture review"
                      minLength={3}
                      maxLength={120}
                      required
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                    />

                    <Textarea
                      label="Agenda (optional)"
                      placeholder="Specific questions, code links, or goals you want feedback on..."
                      rows={4}
                      maxLength={500}
                      value={agenda}
                      onChange={(e) => setAgenda(e.target.value)}
                    />

                    {submitError && (
                      <p className="text-xs text-danger-text" role="alert">
                        {submitError}
                      </p>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      loading={submitting}
                      disabled={!selectedSlot || topic.trim().length < 3}
                      className="w-full"
                    >
                      Request session
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
