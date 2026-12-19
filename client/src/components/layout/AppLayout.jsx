import { useEffect, useRef } from 'react';
import { ChevronDown, PanelLeft, Settings, User } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAdminStore } from '../../store/adminStore';
import { useApplicationStore } from '../../store/applicationStore';
import { useAssessmentStore } from '../../store/assessmentStore';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useConnectionStore } from '../../store/connectionStore';
import { useDashboardStore } from '../../store/dashboardStore';
import { useJobStore } from '../../store/jobStore';
import { useMatchStore } from '../../store/matchStore';
import { useMentoringStore } from '../../store/mentoringStore';
import { useNotificationStore } from '../../store/notificationStore';
import { useOpportunityStore } from '../../store/opportunityStore';
import { useProfileStore } from '../../store/profileStore';
import { useProjectStore } from '../../store/projectStore';
import { useResumeStore } from '../../store/resumeStore';
import { useRoadmapStore } from '../../store/roadmapStore';
import { useSessionStore } from '../../store/sessionStore';
import { useToastStore } from '../../store/toastStore';
import { useUiStore } from '../../store/uiStore';
import { OnboardingModal } from '../onboarding/OnboardingModal';
import { Avatar, Badge, Drawer, Dropdown, IconButton, Tooltip } from '../ui';
import { GlobalSearch } from './GlobalSearch';
import { Logo } from './Logo';
import { NotificationBell } from './NotificationBell';
import { SidebarNavList } from './SidebarNavList';
import { SidebarUserMenu } from './SidebarUserMenu';

const FOCUS_REFRESH_THROTTLE_MS = 30 * 1000;
let lastFocusRefreshAt = 0;

function resetAllDomainStores() {
  useProfileStore.getState().resetProfileState();
  useProjectStore.getState().resetProjectState();
  useResumeStore.getState().resetResumeState();
  useAssessmentStore.getState().resetAssessmentState();
  useRoadmapStore.getState().resetRoadmapState();
  useMatchStore.getState().resetMatchState();
  useConnectionStore.getState().resetConnectionState();
  useChatStore.getState().resetChatState();
  useJobStore.getState().resetJobState();
  useMentoringStore.getState().resetMentoringState();
  useSessionStore.getState().resetSessionState();
  useOpportunityStore.getState().resetOpportunityState();
  useApplicationStore.getState().resetApplicationState();
  useNotificationStore.getState().resetNotificationState();
  useAdminStore.getState().resetAdminState();
  useDashboardStore.getState().resetDashboardState();
}

export function AppLayout({ children }) {
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebarCollapsed = useUiStore((s) => s.toggleSidebarCollapsed);
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((s) => s.setMobileSidebarOpen);
  const tourOpen = useUiStore((s) => s.tourOpen);
  const setTourOpen = useUiStore((s) => s.setTourOpen);

  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const fetchNotificationUnreadCount = useNotificationStore(
    (s) => s.fetchUnreadCount,
  );
  const initNotificationRealtime = useNotificationStore(
    (s) => s.initRealtime,
  );
  const teardownNotificationRealtime = useNotificationStore(
    (s) => s.teardownRealtime,
  );
  const initRealtime = useChatStore((s) => s.initRealtime);
  const teardownRealtime = useChatStore((s) => s.teardownRealtime);
  const loadUnreadSummary = useChatStore((s) => s.loadUnreadSummary);
  const chatUnread = useChatStore((s) => s.unreadSummary?.total ?? 0);
  const fetchCounts = useConnectionStore((s) => s.fetchCounts);
  const incomingPending = useConnectionStore(
    (s) => s.counts?.incomingPending ?? 0,
  );
  const addToast = useToastStore((s) => s.addToast);
  const navigate = useNavigate();
  const location = useLocation();
  const mainRef = useRef(null);
  const isChatRoute = location.pathname.startsWith('/chat');

  // Scroll <main> back to top on route navigation
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!user?.id) {
      lastFocusRefreshAt = 0;
      return undefined;
    }

    fetchCounts().catch(() => {});
    loadUnreadSummary().catch(() => {});
    fetchNotificationUnreadCount().catch(() => {});
    if (lastFocusRefreshAt === 0) {
      lastFocusRefreshAt = Date.now();
    }

    initRealtime({
      onAuthError: () => {
        lastFocusRefreshAt = 0;
        resetAllDomainStores();
        logout();
        addToast({
          variant: 'warning',
          title: 'Your session expired',
          description: 'Please sign in again to continue.',
        });
        navigate('/login', { replace: true });
      },
    });
    initNotificationRealtime();

    const handleFocus = () => {
      const now = Date.now();
      if (now - lastFocusRefreshAt < FOCUS_REFRESH_THROTTLE_MS) {
        return;
      }
      lastFocusRefreshAt = now;
      fetchCounts({ force: true }).catch(() => {});
      loadUnreadSummary({ force: true }).catch(() => {});
      fetchNotificationUnreadCount({ force: true }).catch(() => {});
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      teardownNotificationRealtime();
      teardownRealtime();
    };
  }, [
    user?.id,
    fetchCounts,
    loadUnreadSummary,
    fetchNotificationUnreadCount,
    initRealtime,
    initNotificationRealtime,
    teardownRealtime,
    teardownNotificationRealtime,
    logout,
    addToast,
    navigate,
  ]);

  const handleLogout = () => {
    lastFocusRefreshAt = 0;
    setTourOpen(false);
    resetAllDomainStores();
    logout();
    navigate('/', { replace: true });
  };

  const sidebarToggleLabel = sidebarCollapsed
    ? 'Expand sidebar'
    : 'Collapse sidebar';

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex bg-background text-foreground">
      <a
        href="#app-main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-accent focus:text-accent-foreground focus:shadow-md"
      >
        Skip to content
      </a>

      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Sidebar"
        className={`hidden lg:flex flex-col shrink-0 h-full border-r border-border-subtle bg-surface transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div
          className={`h-16 border-b border-border-subtle flex items-center shrink-0 ${
            sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-4'
          }`}
        >
          {sidebarCollapsed ? (
            <Tooltip
              content={sidebarToggleLabel}
              side="right"
              className="flex items-center justify-center"
            >
              <button
                type="button"
                data-sidebar-header-toggle="true"
                aria-label={sidebarToggleLabel}
                aria-expanded={false}
                onClick={toggleSidebarCollapsed}
                className="group relative h-10 w-10 p-0 mx-auto rounded-md inline-flex items-center justify-center hover:bg-surface-raised transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="absolute inset-0 flex items-center justify-center transition-opacity duration-150 group-hover:opacity-0 group-focus-visible:opacity-0">
                  <Logo variant="mark" size="sm" />
                </span>
                <span className="absolute inset-0 flex items-center justify-center text-muted group-hover:text-foreground group-focus-visible:text-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                  <PanelLeft className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </button>
            </Tooltip>
          ) : (
            <>
              <Link
                to="/welcome"
                aria-label="SkillSync overview"
                className="inline-flex items-center min-h-[36px] rounded-md"
              >
                <Logo variant="inline" size="sm" />
              </Link>
              <Tooltip content={sidebarToggleLabel} side="right">
                <button
                  type="button"
                  aria-label={sidebarToggleLabel}
                  aria-expanded={true}
                  onClick={toggleSidebarCollapsed}
                  className="h-9 w-9 rounded-md inline-flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-raised transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent shrink-0"
                >
                  <PanelLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </Tooltip>
            </>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll">
          <SidebarNavList
            collapsed={sidebarCollapsed}
            incomingPending={incomingPending}
            chatUnread={chatUnread}
            userRole={user?.role || ''}
          />
        </div>

        <SidebarUserMenu
          user={user}
          collapsed={sidebarCollapsed}
          onLogout={handleLogout}
        />
      </aside>

      {/* Mobile slide-in Drawer sidebar */}
      <Drawer
        open={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
        side="left"
        title="SkillSync"
      >
        <div className="flex flex-col h-full">
          <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll">
            <SidebarNavList
              collapsed={false}
              incomingPending={incomingPending}
              chatUnread={chatUnread}
              userRole={user?.role || ''}
              onNavigate={() => setMobileSidebarOpen(false)}
            />
          </div>
          <SidebarUserMenu
            user={user}
            collapsed={false}
            onLogout={handleLogout}
            onNavigate={() => setMobileSidebarOpen(false)}
          />
        </div>
      </Drawer>

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        <header className="h-16 shrink-0 z-30 border-b border-border-subtle bg-background/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <IconButton
              aria-label="Open navigation menu"
              className="lg:hidden h-9 w-9"
              onClick={() => setMobileSidebarOpen(true)}
            >
              <PanelLeft className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {user && <GlobalSearch />}
            {user && <NotificationBell />}
            {user && (
              <Dropdown
                align="right"
                trigger={
                  <button
                    type="button"
                    aria-label="Profile menu"
                    className="inline-flex items-center gap-2 min-h-[38px] pl-1.5 pr-2.5 py-1 rounded-md border border-border bg-surface-raised hover:bg-surface transition-colors duration-150 cursor-pointer"
                  >
                    <Avatar
                      src={user.avatarUrl || ''}
                      name={user.name}
                      size="xs"
                    />
                    <span className="hidden sm:inline text-sm font-medium text-foreground max-w-[140px] truncate">
                      {user.name}
                    </span>
                    <Badge variant="accent" className="hidden md:inline-flex capitalize">
                      {user.role}
                    </Badge>
                    <ChevronDown className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
                  </button>
                }
                items={[
                  {
                    id: 'profile',
                    label: 'Profile',
                    icon: <User className="h-4 w-4" />,
                    onClick: () => navigate('/profile'),
                  },
                  {
                    id: 'settings',
                    label: 'Settings',
                    icon: <Settings className="h-4 w-4" />,
                    onClick: () => navigate('/settings'),
                  },
                ]}
              />
            )}
          </div>
        </header>

        <main
          ref={mainRef}
          id="app-main-content"
          tabIndex={-1}
          className={
            isChatRoute
              ? 'flex-1 w-full min-h-0 overflow-hidden focus:outline-none'
              : 'flex-1 w-full min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8 focus:outline-none'
          }
        >
          {children}
        </main>
      </div>

      {tourOpen && (
        <OnboardingModal
          open={tourOpen}
          tourOnly
          onClose={() => setTourOpen(false)}
        />
      )}
    </div>
  );
}
