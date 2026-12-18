import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarOff,
  Clock,
  Eye,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  BUFFER_MINUTES_OPTIONS,
  MAX_DAYS_AHEAD_OPTIONS,
  MAX_SESSIONS_PER_DAY_OPTIONS,
  MIN_NOTICE_HOURS_OPTIONS,
  SESSION_MINUTES_OPTIONS,
} from '../../api/mentoring';
import { getMentorSlotsApi } from '../../api/sessions';
import { useAuthStore } from '../../store/authStore';
import { useMentoringStore } from '../../store/mentoringStore';
import { useToastStore } from '../../store/toastStore';
import {
  WEEKDAY_OPTIONS,
  formatClockTime,
  formatDateKeyLabel,
  getTimeSelectOptions,
} from '../../utils/sessionTime';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  Select,
  SkeletonText,
  Switch,
  Textarea,
} from '../ui';

const START_TIME_OPTIONS = getTimeSelectOptions({ includeMidnightEnd: false });
const END_TIME_OPTIONS = getTimeSelectOptions({ includeMidnightEnd: true });
const WEEKDAY_SELECT_OPTIONS = WEEKDAY_OPTIONS.map((d) => ({
  value: d.value,
  label: d.label,
}));

function hasOverlappingRules(rules) {
  const byDay = new Map();
  for (const r of rules) {
    if (!byDay.has(r.weekday)) byDay.set(r.weekday, []);
    byDay.get(r.weekday).push(r);
  }
  for (const [weekday, dayRules] of byDay.entries()) {
    const sorted = [...dayRules].sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 0; i < sorted.length; i += 1) {
      if (sorted[i].endMinute <= sorted[i].startMinute) {
        const dayLabel =
          WEEKDAY_OPTIONS.find((d) => d.value === weekday)?.label || 'Day';
        return `${dayLabel}: end time must be after start time.`;
      }
      if (i > 0 && sorted[i].startMinute < sorted[i - 1].endMinute) {
        const dayLabel =
          WEEKDAY_OPTIONS.find((d) => d.value === weekday)?.label || 'Day';
        return `${dayLabel}: two availability windows overlap.`;
      }
    }
  }
  return '';
}

export function MentorAvailabilityPanel() {
  const userId = useAuthStore((s) => s.user?.id || '');
  const timezone = useMentoringStore((s) => s.timezone);
  const hasValidTimezone = useMentoringStore((s) => s.hasValidTimezone);
  const settings = useMentoringStore((s) => s.settings);
  const rules = useMentoringStore((s) => s.rules);
  const exceptions = useMentoringStore((s) => s.exceptions);
  const status = useMentoringStore((s) => s.status);
  const error = useMentoringStore((s) => s.error);
  const savingSettings = useMentoringStore((s) => s.savingSettings);
  const savingRules = useMentoringStore((s) => s.savingRules);
  const savingException = useMentoringStore((s) => s.savingException);
  const fetchAvailability = useMentoringStore((s) => s.fetchAvailability);
  const saveSettings = useMentoringStore((s) => s.saveSettings);
  const saveRules = useMentoringStore((s) => s.saveRules);
  const addException = useMentoringStore((s) => s.addException);
  const removeException = useMentoringStore((s) => s.removeException);
  const addToast = useToastStore((s) => s.addToast);

  const [ruleEdits, setRuleEdits] = useState(null);
  const [settingsEdits, setSettingsEdits] = useState(null);
  const [blockDate, setBlockDate] = useState('');
  const [blockNote, setBlockNote] = useState('');
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);

  useEffect(() => {
    fetchAvailability().catch(() => {});
  }, [fetchAvailability]);

  useEffect(() => {
    if (!userId || !hasValidTimezone) {
      return undefined;
    }
    let cancelled = false;
    getMentorSlotsApi(userId, { days: 7 })
      .then((res) => {
        if (!cancelled) {
          setPreviewData(res);
          setPreviewLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewData(null);
          setPreviewLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId, hasValidTimezone, rules, settings, exceptions, previewNonce]);

  const serverRules = useMemo(
    () =>
      rules.map((r) => ({
        weekday: r.weekday,
        startMinute: r.startMinute,
        endMinute: r.endMinute,
        isActive: r.isActive !== false,
      })),
    [rules],
  );

  const draftRules = ruleEdits ?? serverRules;
  const draftSettings = settingsEdits ?? settings;

  const ruleValidationError = useMemo(
    () => hasOverlappingRules(draftRules),
    [draftRules],
  );

  const rulesDirty = useMemo(() => {
    const normalize = (arr) =>
      arr.map((r) => ({
        weekday: Number(r.weekday),
        startMinute: Number(r.startMinute),
        endMinute: Number(r.endMinute),
        isActive: r.isActive !== false,
      }));
    return (
      JSON.stringify(normalize(draftRules)) !==
      JSON.stringify(normalize(serverRules))
    );
  }, [draftRules, serverRules]);

  const settingsDirty = useMemo(() => {
    if (!draftSettings || !settings) return false;
    return JSON.stringify(draftSettings) !== JSON.stringify(settings);
  }, [draftSettings, settings]);

  if (status === 'loading' && !draftSettings) {
    return (
      <Card>
        <CardContent className="py-6">
          <SkeletonText lines={8} />
        </CardContent>
      </Card>
    );
  }

  if (status === 'error' && !draftSettings) {
    return (
      <ErrorState
        title="Unable to load mentoring availability"
        description={error || 'Please try again.'}
        onRetry={() => fetchAvailability().catch(() => {})}
      />
    );
  }

  const triggerPreviewRefresh = () => {
    setPreviewLoading(true);
    setPreviewNonce((n) => n + 1);
  };

  const handleAddRule = () => {
    if (draftRules.length >= 20) return;
    setRuleEdits((prev) => {
      const base = prev ?? serverRules;
      return [
        ...base,
        {
          weekday: 1,
          startMinute: 9 * 60,
          endMinute: 12 * 60,
          isActive: true,
        },
      ];
    });
  };

  const handleUpdateRule = (index, field, val) => {
    setRuleEdits((prev) => {
      const base = prev ?? serverRules;
      return base.map((item, idx) =>
        idx === index ? { ...item, [field]: Number(val) } : item,
      );
    });
  };

  const handleRemoveRule = (index) => {
    setRuleEdits((prev) => {
      const base = prev ?? serverRules;
      return base.filter((_, idx) => idx !== index);
    });
  };

  const handleSaveRules = async () => {
    if (ruleValidationError) {
      addToast({
        variant: 'error',
        title: 'Fix schedule conflict',
        description: ruleValidationError,
      });
      return;
    }

    try {
      await saveRules(draftRules);
      setRuleEdits(null);
      addToast({
        variant: 'success',
        title: 'Weekly availability saved',
      });
      triggerPreviewRefresh();
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not save availability',
        description: err?.message || 'Please check your schedule rules.',
      });
    }
  };

  const updateDraftSetting = (patch) => {
    setSettingsEdits((prev) => {
      const base = prev ?? settings;
      if (!base) return prev;
      return { ...base, ...patch };
    });
  };

  const handleSaveSettings = async (event) => {
    event.preventDefault();
    if (!draftSettings) return;
    try {
      await saveSettings({
        sessionMinutes: Number(draftSettings.sessionMinutes),
        bufferMinutes: Number(draftSettings.bufferMinutes),
        minNoticeHours: Number(draftSettings.minNoticeHours),
        maxDaysAhead: Number(draftSettings.maxDaysAhead),
        maxSessionsPerDay: Number(draftSettings.maxSessionsPerDay),
        meetingLink: (draftSettings.meetingLink || '').trim(),
        meetingInstructions: draftSettings.meetingInstructions || '',
        acceptingBookings: Boolean(draftSettings.acceptingBookings),
      });
      setSettingsEdits(null);
      addToast({
        variant: 'success',
        title: 'Session settings updated',
      });
      triggerPreviewRefresh();
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not update settings',
        description: err?.message || 'Please verify your meeting link and inputs.',
      });
    }
  };

  const handleAddException = async (event) => {
    event.preventDefault();
    if (!blockDate) return;
    try {
      await addException({ date: blockDate, note: blockNote.trim() });
      setBlockDate('');
      setBlockNote('');
      addToast({
        variant: 'success',
        title: 'Date blocked',
      });
      triggerPreviewRefresh();
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not block date',
        description: err?.message || 'Please try another date.',
      });
    }
  };

  const handleDeleteException = async (id) => {
    try {
      await removeException(id);
      addToast({
        variant: 'info',
        title: 'Blocked date removed',
      });
      triggerPreviewRefresh();
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not remove date',
        description: err?.message || 'Please try again.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {!hasValidTimezone ? (
        <Card className="border-warning/40 bg-warning-subtle/40">
          <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="h-5 w-5 text-warning-fg shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Timezone required before accepting bookings
                </p>
                <p className="text-xs text-muted mt-0.5">
                  Weekly availability is defined in your IANA timezone so daylight-saving changes stay accurate.
                </p>
              </div>
            </div>
            <Link to="/profile?tab=profile" className="shrink-0">
              <Button type="button" variant="primary" size="sm">
                Set timezone in Profile
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-lg border border-border-subtle bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2 text-foreground">
            <Clock className="h-4 w-4 text-accent-text shrink-0" aria-hidden="true" />
            <span>
              Your weekly schedule uses{' '}
              <strong className="font-mono">{timezone}</strong>
            </span>
          </div>
          <Link
            to="/profile?tab=profile"
            className="text-xs font-medium text-accent-text hover:underline"
          >
            Update timezone
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Weekly availability</CardTitle>
                  <CardDescription>
                    Add recurring 15-minute aligned windows in your timezone (up to 20 windows).
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!hasValidTimezone || draftRules.length >= 20}
                  onClick={handleAddRule}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add window</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pb-6 flex flex-col gap-4">
              {draftRules.length === 0 ? (
                <EmptyState
                  icon={<Clock className="h-5 w-5" />}
                  title="No weekly hours configured"
                  description="Add at least one time window so connected learners can request 1-on-1 sessions."
                />
              ) : (
                <div className="flex flex-col gap-3">
                  {draftRules.map((rule, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr_1fr_auto] gap-2.5 items-end p-3 rounded-md border border-border-subtle bg-surface"
                    >
                      <Select
                        label={idx === 0 ? 'Day' : undefined}
                        aria-label={`Weekday for rule ${idx + 1}`}
                        value={rule.weekday}
                        onChange={(e) =>
                          handleUpdateRule(idx, 'weekday', e.target.value)
                        }
                        options={WEEKDAY_SELECT_OPTIONS}
                      />
                      <Select
                        label={idx === 0 ? 'From' : undefined}
                        aria-label={`Start time for rule ${idx + 1}`}
                        value={rule.startMinute}
                        onChange={(e) =>
                          handleUpdateRule(idx, 'startMinute', e.target.value)
                        }
                        options={START_TIME_OPTIONS}
                      />
                      <Select
                        label={idx === 0 ? 'To' : undefined}
                        aria-label={`End time for rule ${idx + 1}`}
                        value={rule.endMinute}
                        onChange={(e) =>
                          handleUpdateRule(idx, 'endMinute', e.target.value)
                        }
                        options={END_TIME_OPTIONS}
                      />
                      <IconButton
                        type="button"
                        variant="ghost"
                        aria-label={`Remove window ${idx + 1}`}
                        onClick={() => handleRemoveRule(idx)}
                      >
                        <Trash2 className="h-4 w-4 text-muted" aria-hidden="true" />
                      </IconButton>
                    </div>
                  ))}
                </div>
              )}

              {ruleValidationError && (
                <p className="text-xs text-danger-text" role="alert">
                  {ruleValidationError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-border-subtle">
                {rulesDirty && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={savingRules}
                    onClick={() => setRuleEdits(null)}
                  >
                    Reset
                  </Button>
                )}
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={savingRules}
                  disabled={!hasValidTimezone || Boolean(ruleValidationError) || !rulesDirty}
                  onClick={handleSaveRules}
                >
                  Save weekly schedule
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Blocked dates</CardTitle>
              <CardDescription>
                Block specific calendar dates when you are away. Confirmed sessions already booked on those dates are unaffected unless you cancel them.
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-6 flex flex-col gap-4">
              <form
                onSubmit={handleAddException}
                className="grid grid-cols-1 sm:grid-cols-[160px_1fr_auto] gap-2.5 items-end"
              >
                <Input
                  type="date"
                  label="Date"
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                  disabled={!hasValidTimezone || savingException}
                  required
                />
                <Input
                  label="Note (optional)"
                  placeholder="e.g. Travelling, conference"
                  maxLength={100}
                  value={blockNote}
                  onChange={(e) => setBlockNote(e.target.value)}
                  disabled={!hasValidTimezone || savingException}
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  loading={savingException}
                  disabled={!hasValidTimezone || !blockDate}
                  className="min-h-[42px]"
                >
                  <CalendarOff className="h-4 w-4" aria-hidden="true" />
                  <span>Block</span>
                </Button>
              </form>

              {exceptions.length === 0 ? (
                <p className="text-xs text-muted">No blocked dates.</p>
              ) : (
                <ul className="divide-y divide-border-subtle rounded-md border border-border-subtle">
                  {exceptions.map((ex) => (
                    <li
                      key={ex.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-medium text-foreground tabular-nums">
                          {ex.date}
                        </span>
                        {ex.note && (
                          <span className="text-muted ml-2 text-xs">
                            — {ex.note}
                          </span>
                        )}
                      </div>
                      <IconButton
                        type="button"
                        size="sm"
                        aria-label={`Remove blocked date ${ex.date}`}
                        onClick={() => handleDeleteException(ex.id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-6">
          {draftSettings && (
            <Card>
              <CardHeader>
                <CardTitle>Session settings</CardTitle>
                <CardDescription>
                  Configure session length, buffers, notice period, and meeting link.
                </CardDescription>
              </CardHeader>
              <CardContent className="pb-6">
                <form onSubmit={handleSaveSettings} className="flex flex-col gap-4">
                  <Switch
                    checked={Boolean(draftSettings.acceptingBookings)}
                    onCheckedChange={(val) =>
                      updateDraftSetting({ acceptingBookings: val })
                    }
                    label="Accepting bookings"
                    description="Pause new session requests without erasing your weekly rules."
                    className="w-full"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select
                      label="Session duration"
                      value={draftSettings.sessionMinutes}
                      onChange={(e) =>
                        updateDraftSetting({
                          sessionMinutes: Number(e.target.value),
                        })
                      }
                      options={SESSION_MINUTES_OPTIONS.map((m) => ({
                        value: m,
                        label: `${m} minutes`,
                      }))}
                    />
                    <Select
                      label="Buffer between sessions"
                      value={draftSettings.bufferMinutes}
                      onChange={(e) =>
                        updateDraftSetting({
                          bufferMinutes: Number(e.target.value),
                        })
                      }
                      options={BUFFER_MINUTES_OPTIONS.map((m) => ({
                        value: m,
                        label: m === 0 ? 'No buffer' : `${m} minutes`,
                      }))}
                    />
                    <Select
                      label="Minimum notice"
                      value={draftSettings.minNoticeHours}
                      onChange={(e) =>
                        updateDraftSetting({
                          minNoticeHours: Number(e.target.value),
                        })
                      }
                      options={MIN_NOTICE_HOURS_OPTIONS.map((h) => ({
                        value: h,
                        label: `${h} hours`,
                      }))}
                    />
                    <Select
                      label="Booking window"
                      value={draftSettings.maxDaysAhead}
                      onChange={(e) =>
                        updateDraftSetting({
                          maxDaysAhead: Number(e.target.value),
                        })
                      }
                      options={MAX_DAYS_AHEAD_OPTIONS.map((d) => ({
                        value: d,
                        label: `${d} days ahead`,
                      }))}
                    />
                  </div>

                  <Select
                    label="Max sessions per day"
                    value={draftSettings.maxSessionsPerDay}
                    onChange={(e) =>
                      updateDraftSetting({
                        maxSessionsPerDay: Number(e.target.value),
                      })
                    }
                    options={MAX_SESSIONS_PER_DAY_OPTIONS.map((n) => ({
                      value: n,
                      label: `${n} ${n === 1 ? 'session' : 'sessions'}`,
                    }))}
                  />

                  <Input
                    type="url"
                    label="Default meeting link"
                    placeholder="https://meet.google.com/abc-defg-hij"
                    hint="Shown only to your learner after you confirm their session."
                    maxLength={300}
                    value={draftSettings.meetingLink || ''}
                    onChange={(e) =>
                      updateDraftSetting({ meetingLink: e.target.value })
                    }
                  />

                  <Textarea
                    label="Meeting instructions (optional)"
                    placeholder="e.g. Join 2 minutes early with your questions prepared."
                    rows={2}
                    maxLength={300}
                    value={draftSettings.meetingInstructions || ''}
                    onChange={(e) =>
                      updateDraftSetting({
                        meetingInstructions: e.target.value,
                      })
                    }
                  />

                  <div className="pt-2 flex justify-end gap-2 border-t border-border-subtle">
                    {settingsDirty && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={savingSettings}
                        onClick={() => setSettingsEdits(null)}
                      >
                        Reset
                      </Button>
                    )}
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      loading={savingSettings}
                      disabled={!settingsDirty}
                    >
                      Save settings
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Eye className="h-4 w-4 text-accent-text" aria-hidden="true" />
                  <span>What learners will see</span>
                </CardTitle>
                <IconButton
                  type="button"
                  size="sm"
                  aria-label="Refresh slot preview"
                  disabled={!hasValidTimezone || previewLoading}
                  onClick={triggerPreviewRefresh}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${previewLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </IconButton>
              </div>
              <CardDescription>
                Live 7-day slot preview in {timezone || 'your timezone'}.
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-5">
              {!hasValidTimezone ? (
                <p className="text-xs text-muted">
                  Set your timezone to preview open slots.
                </p>
              ) : previewLoading && !previewData ? (
                <SkeletonText lines={4} />
              ) : !previewData?.days?.some((d) => d.slots.length > 0) ? (
                <p className="text-xs text-muted leading-relaxed">
                  No bookable slots in the next 7 days. Add weekly windows or check your minimum notice and booking settings.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {previewData.days
                    .filter((d) => d.slots.length > 0 || d.blocked)
                    .slice(0, 5)
                    .map((day) => (
                      <div key={day.date} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-xs font-medium text-foreground">
                          <span>{formatDateKeyLabel(day.date, timezone)}</span>
                          {day.blocked && (
                            <Badge variant="neutral">Blocked</Badge>
                          )}
                        </div>
                        {!day.blocked && (
                          <div className="flex flex-wrap gap-1.5">
                            {day.slots.slice(0, 6).map((slot) => (
                              <span
                                key={slot.startsAt}
                                className="px-2 py-1 rounded-sm bg-surface border border-border-subtle text-xs font-mono text-muted tabular-nums"
                              >
                                {formatClockTime(slot.startsAt, timezone, false)}
                              </span>
                            ))}
                            {day.slots.length > 6 && (
                              <span className="px-2 py-1 text-xs text-muted">
                                +{day.slots.length - 6} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
