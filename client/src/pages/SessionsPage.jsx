import { useEffect, useState } from 'react';
import { CalendarClock, Users } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { MentorAvailabilityPanel } from '../components/sessions/MentorAvailabilityPanel';
import { SessionCard } from '../components/sessions/SessionCard';
import {
  CancelSessionModal,
  ConfirmSessionModal,
  DeclineSessionModal,
  FinalizeSessionModal,
} from '../components/sessions/SessionModals';
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Skeleton,
  Tabs,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useMentoringStore } from '../store/mentoringStore';
import { useSessionStore } from '../store/sessionStore';
import { useToastStore } from '../store/toastStore';
import { resolveViewerTimezone } from '../utils/sessionTime';

const LATE_CANCEL_THRESHOLD_MS = 2 * 60 * 60 * 1000;

export default function SessionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const addToast = useToastStore((s) => s.addToast);

  const items = useSessionStore((s) => s.items);
  const pagination = useSessionStore((s) => s.pagination);
  const listStatus = useSessionStore((s) => s.listStatus);
  const listError = useSessionStore((s) => s.listError);
  const actionLoadingId = useSessionStore((s) => s.actionLoadingId);
  const fetchSessions = useSessionStore((s) => s.fetchSessions);
  const runSessionAction = useSessionStore((s) => s.runSessionAction);

  const mentorSettings = useMentoringStore((s) => s.settings);
  const fetchAvailability = useMentoringStore((s) => s.fetchAvailability);

  const isMentor = user?.role === 'mentor';
  const rawTab = searchParams.get('tab') || 'upcoming';
  const validTabs = isMentor
    ? ['upcoming', 'requests', 'past', 'availability']
    : ['upcoming', 'requests', 'past'];
  const activeTab = validTabs.includes(rawTab) ? rawTab : 'upcoming';

  const [page, setPage] = useState(1);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [declineTarget, setDeclineTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [isLateLearnerCancel, setIsLateLearnerCancel] = useState(false);
  const [finalizeState, setFinalizeState] = useState({
    session: null,
    mode: 'complete',
  });

  const viewerTimezone = resolveViewerTimezone(user?.profile?.timezone);

  useEffect(() => {
    if (isMentor && !mentorSettings) {
      fetchAvailability().catch(() => {});
    }
  }, [isMentor, mentorSettings, fetchAvailability]);

  useEffect(() => {
    if (activeTab === 'availability') return;

    const params =
      activeTab === 'requests'
        ? { when: 'upcoming', status: 'requested', page }
        : activeTab === 'past'
          ? { when: 'past', status: '', page }
          : { when: 'upcoming', status: '', page };

    fetchSessions(params).catch(() => {});
  }, [activeTab, page, fetchSessions]);

  const handleTabChange = (nextTab) => {
    setPage(1);
    setSearchParams({ tab: nextTab });
  };

  const refreshCurrentTab = () => {
    if (activeTab === 'availability') return;
    const params =
      activeTab === 'requests'
        ? { when: 'upcoming', status: 'requested', page }
        : activeTab === 'past'
          ? { when: 'past', status: '', page }
          : { when: 'upcoming', status: '', page };
    fetchSessions(params).catch(() => {});
  };

  const handleConfirm = async (id, payload) => {
    await runSessionAction(id, 'confirm', payload);
    addToast({ variant: 'success', title: 'Session confirmed' });
    refreshCurrentTab();
  };

  const handleDecline = async (id, payload) => {
    await runSessionAction(id, 'decline', payload);
    addToast({ variant: 'info', title: 'Session request declined' });
    refreshCurrentTab();
  };

  const handleCancel = async (id, payload) => {
    await runSessionAction(id, 'cancel', payload);
    addToast({ variant: 'info', title: 'Session cancelled' });
    refreshCurrentTab();
  };

  const handleFinalize = async (id, mode, payload) => {
    await runSessionAction(id, mode, payload);
    addToast({
      variant: 'success',
      title: mode === 'no-show' ? 'Marked as no-show' : 'Session completed',
    });
    refreshCurrentTab();
  };

  const tabItems = [
    { value: 'upcoming', label: 'Upcoming' },
    { value: 'requests', label: 'Requests' },
    { value: 'past', label: 'Past' },
  ];
  if (isMentor) {
    tabItems.push({ value: 'availability', label: 'Availability' });
  }

  const handleOpenCancel = (session) => {
    const late = Boolean(
      session &&
        session.viewerRole === 'learner' &&
        new Date(session.startsAt).getTime() - Date.now() <
          LATE_CANCEL_THRESHOLD_MS,
    );
    setIsLateLearnerCancel(late);
    setCancelTarget(session);
  };

  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-6">
      <PageHeader
        eyebrow="Mentorship"
        title="Sessions"
        description={`1-on-1 mentoring sessions. All times are shown in your timezone (${viewerTimezone}).`}
        action={
          <Link to="/network">
            <Button type="button" variant="secondary" size="sm">
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Mentorship connections</span>
            </Button>
          </Link>
        }
      />

      <Tabs value={activeTab} onChange={handleTabChange} items={tabItems} />

      {activeTab === 'availability' && isMentor ? (
        <MentorAvailabilityPanel />
      ) : listStatus === 'loading' && items.length === 0 ? (
        <div className="flex flex-col gap-4">
          {[0, 1, 2].map((idx) => (
            <Card key={idx}>
              <CardContent className="py-5 flex flex-col gap-3">
                <Skeleton className="h-5 w-64" />
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : listStatus === 'error' ? (
        <ErrorState
          title="Unable to load sessions"
          description={listError || 'Please try again.'}
          onRetry={refreshCurrentTab}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title={
            activeTab === 'requests'
              ? 'No pending session requests'
              : activeTab === 'past'
                ? 'No past sessions yet'
                : 'No upcoming sessions'
          }
          description={
            isMentor
              ? activeTab === 'requests'
                ? 'When a connected learner requests a slot, it will appear here for your confirmation.'
                : 'Configure your weekly schedule in the Availability tab so connected learners can book time with you.'
              : 'Connect with a mentor in Network and click "Book a session" to schedule 1-on-1 time.'
          }
          action={
            isMentor ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleTabChange('availability')}
              >
                Manage availability
              </Button>
            ) : (
              <Link to="/network">
                <Button type="button" variant="secondary" size="sm">
                  View mentorship connections
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              viewerTimezone={viewerTimezone}
              busy={actionLoadingId === session.id}
              onOpenConfirm={setConfirmTarget}
              onOpenDecline={setDeclineTarget}
              onOpenCancel={handleOpenCancel}
              onOpenFinalize={(s, mode) => setFinalizeState({ session: s, mode })}
            />
          ))}

          {pagination.totalPages > 1 && (
            <div className="pt-2 flex justify-center">
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      )}

      <ConfirmSessionModal
        key={confirmTarget?.id || 'confirm-none'}
        session={confirmTarget}
        defaultMeetingLink={mentorSettings?.meetingLink || ''}
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleConfirm}
        loading={Boolean(
          confirmTarget && actionLoadingId === confirmTarget.id,
        )}
      />

      <DeclineSessionModal
        key={declineTarget?.id || 'decline-none'}
        session={declineTarget}
        open={Boolean(declineTarget)}
        onClose={() => setDeclineTarget(null)}
        onDecline={handleDecline}
        loading={Boolean(
          declineTarget && actionLoadingId === declineTarget.id,
        )}
      />

      <CancelSessionModal
        key={cancelTarget?.id || 'cancel-none'}
        session={cancelTarget}
        isLateLearnerCancel={isLateLearnerCancel}
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onCancel={handleCancel}
        loading={Boolean(cancelTarget && actionLoadingId === cancelTarget.id)}
      />

      <FinalizeSessionModal
        key={
          finalizeState.session
            ? `${finalizeState.session.id}-${finalizeState.mode}`
            : 'finalize-none'
        }
        session={finalizeState.session}
        mode={finalizeState.mode}
        open={Boolean(finalizeState.session)}
        onClose={() => setFinalizeState({ session: null, mode: 'complete' })}
        onFinalize={handleFinalize}
        loading={Boolean(
          finalizeState.session && actionLoadingId === finalizeState.session.id,
        )}
      />
    </div>
  );
}
