import { useEffect, useMemo, useState } from 'react';
import { Bell, Mail, ShieldCheck } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  SkeletonText,
  Switch,
} from '../ui';
import { useNotificationStore } from '../../store/notificationStore';
import { useToastStore } from '../../store/toastStore';

const CATEGORY_ROWS = [
  {
    key: 'connections',
    label: 'Connections',
    description: 'New connection/mentorship requests and accepted requests.',
    hasInApp: true,
    hasEmail: true,
  },
  {
    key: 'learning',
    label: 'Learning',
    description: 'Verified skill badges and completed learning roadmaps.',
    hasInApp: true,
    hasEmail: true,
  },
  {
    key: 'applications',
    label: 'Applications',
    description: 'New opportunity applicants and application status changes.',
    hasInApp: true,
    hasEmail: true,
  },
  {
    key: 'sessions',
    label: 'Sessions',
    description: 'Mentoring session requests, confirmations, cancellations, and reminders.',
    hasInApp: true,
    hasEmail: true,
  },
  {
    key: 'messages',
    label: 'Messages',
    description: 'Email reminders when direct messages stay unread for 10+ minutes.',
    hasInApp: false,
    hasEmail: true,
  },
  {
    key: 'system',
    label: 'System',
    description: 'Important workspace and study room membership updates.',
    hasInApp: true,
    hasEmail: true,
  },
];

function clonePrefs(prefs) {
  if (!prefs) return null;
  return {
    emailEnabled: prefs.emailEnabled !== false,
    categories: {
      connections: {
        inApp: prefs.categories?.connections?.inApp !== false,
        email: prefs.categories?.connections?.email !== false,
      },
      learning: {
        inApp: prefs.categories?.learning?.inApp !== false,
        email: Boolean(prefs.categories?.learning?.email),
      },
      applications: {
        inApp: prefs.categories?.applications?.inApp !== false,
        email: prefs.categories?.applications?.email !== false,
      },
      sessions: {
        inApp: prefs.categories?.sessions?.inApp !== false,
        email: prefs.categories?.sessions?.email !== false,
      },
      messages: {
        email: prefs.categories?.messages?.email !== false,
      },
      system: {
        inApp: prefs.categories?.system?.inApp !== false,
        email: Boolean(prefs.categories?.system?.email),
      },
    },
  };
}

export function NotificationPreferencesPanel() {
  const preferences = useNotificationStore((s) => s.preferences);
  const prefsStatus = useNotificationStore((s) => s.prefsStatus);
  const prefsError = useNotificationStore((s) => s.prefsError);
  const savingPrefs = useNotificationStore((s) => s.savingPrefs);
  const fetchPreferences = useNotificationStore((s) => s.fetchPreferences);
  const savePreferences = useNotificationStore((s) => s.savePreferences);
  const addToast = useToastStore((s) => s.addToast);

  const [draftEdits, setDraftEdits] = useState(null);

  useEffect(() => {
    fetchPreferences().catch(() => {});
  }, [fetchPreferences]);

  const serverDraft = useMemo(() => clonePrefs(preferences), [preferences]);
  const draft = draftEdits ?? serverDraft;

  const isDirty = useMemo(() => {
    if (!draft || !serverDraft) return false;
    return JSON.stringify(draft) !== JSON.stringify(serverDraft);
  }, [draft, serverDraft]);

  if (prefsStatus === 'loading' && !draft) {
    return (
      <Card>
        <CardContent className="py-6">
          <SkeletonText lines={6} />
        </CardContent>
      </Card>
    );
  }

  if (prefsStatus === 'error' && !draft) {
    return (
      <ErrorState
        title="Unable to load notification settings"
        description={prefsError || 'Please try again.'}
        onRetry={() => fetchPreferences().catch(() => {})}
      />
    );
  }

  if (!draft) return null;

  const toggleMasterEmail = (nextVal) => {
    setDraftEdits((prev) => {
      const base = prev ?? serverDraft;
      if (!base) return prev;
      return {
        ...base,
        emailEnabled: nextVal,
      };
    });
  };

  const toggleCategory = (categoryKey, channel, nextVal) => {
    setDraftEdits((prev) => {
      const base = prev ?? serverDraft;
      if (!base) return prev;
      return {
        ...base,
        categories: {
          ...base.categories,
          [categoryKey]: {
            ...base.categories[categoryKey],
            [channel]: nextVal,
          },
        },
      };
    });
  };

  const handleSave = async () => {
    try {
      await savePreferences(draft);
      setDraftEdits(null);
      addToast({
        variant: 'success',
        title: 'Notification preferences saved',
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not save preferences',
        description: err?.message || 'Please try again.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-accent-text" aria-hidden="true" />
            <span>Email delivery</span>
          </CardTitle>
          <CardDescription>
            Control whether SkillSync sends notification emails to your inbox.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-6 flex flex-col gap-4">
          <Switch
            checked={draft.emailEnabled}
            onCheckedChange={toggleMasterEmail}
            label="Email notifications"
            description="Turn off to pause all notification and unread-message reminder emails."
            disabled={savingPrefs}
            className="w-full"
          />

          <div className="rounded-md bg-surface-raised border border-border-subtle px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-muted">
            <ShieldCheck
              className="h-4 w-4 text-accent-text shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              Security emails (email verification, password resets, and password change notices) are always sent and cannot be turned off.
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-accent-text" aria-hidden="true" />
            <span>Notification categories</span>
          </CardTitle>
          <CardDescription>
            Choose which activity updates appear in your notification bell or arrive by email.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-6 flex flex-col gap-4">
          <div className="hidden sm:grid sm:grid-cols-[1fr_100px_100px] gap-4 px-2 pb-2 border-b border-border-subtle text-xs font-medium text-muted">
            <span>Category</span>
            <span className="text-center">In-app</span>
            <span className="text-center">Email</span>
          </div>

          <div className="divide-y divide-border-subtle">
            {CATEGORY_ROWS.map((row) => {
              const cat = draft.categories[row.key];
              const emailDisabled = !draft.emailEnabled || savingPrefs;
              return (
                <div
                  key={row.key}
                  className="py-3.5 px-2 flex flex-col sm:grid sm:grid-cols-[1fr_100px_100px] sm:items-center gap-3 sm:gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {row.label}
                    </p>
                    <p className="text-xs text-muted mt-0.5 leading-relaxed">
                      {row.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-center">
                    {row.hasInApp ? (
                      <Switch
                        checked={cat.inApp}
                        onCheckedChange={(val) =>
                          toggleCategory(row.key, 'inApp', val)
                        }
                        label={<span className="sm:sr-only">{row.label} in-app</span>}
                        disabled={savingPrefs}
                      />
                    ) : (
                      <span className="text-xs text-muted sm:text-center">
                        Chat badge
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-center">
                    {row.hasEmail ? (
                      <Switch
                        checked={cat.email}
                        onCheckedChange={(val) =>
                          toggleCategory(row.key, 'email', val)
                        }
                        label={<span className="sm:sr-only">{row.label} email</span>}
                        disabled={emailDisabled}
                      />
                    ) : (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle">
            {isDirty && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={savingPrefs}
                onClick={() => setDraftEdits(null)}
              >
                Reset
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={savingPrefs}
              disabled={!isDirty}
              onClick={handleSave}
            >
              Save preferences
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
