import { useEffect } from 'react';
import {
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  User,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { getEnabledAppNavRoutes } from '../../lib/routes';
import { useAdminStore } from '../../store/adminStore';
import { useApplicationStore } from '../../store/applicationStore';
import { useAssessmentStore } from '../../store/assessmentStore';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useConnectionStore } from '../../store/connectionStore';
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
import { Avatar, Badge, Drawer, Dropdown, IconButton, Tooltip } from '../ui';
import { GlobalSearch } from './GlobalSearch';
import { Logo } from './Logo';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from './ThemeToggle';

const FOCUS_REFRESH_THROTTLE_MS = 30 * 1000;
let lastFocusRefreshAt = 0;

function SidebarNavList({
  collapsed = false,
  onNavigate,
  incomingPending = 0,
  chatUnread = 0,
  userRole = '',
}) {
  const navRoutes = getEnabledAppNavRoutes(userRole);

  return (
    <nav aria-label="Workspace navigation" className="flex flex-col gap-1 p-3">
      {navRoutes.map((route) => {
        const Icon = route.nav.icon;
        const showNetworkBadge =
          route.path === '/network' && incomingPending > 0;
        const showChatBadge = route.path === '/chat' && chatUnread > 0;
        const badgeCount = showNetworkBadge
          ? incomingPending
          : showChatBadge
            ? chatUnread
            : 0;
        const badgeLabel = showNetworkBadge
          ? `${incomingPending} incoming requests`
          : `${chatUnread} unread messages`;

        const link = (
          <NavLink
            key={route.path}
            to={route.path}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 min-h-[44px] rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                collapsed ? 'justify-center px-0 relative' : ''
              } ${
                isActive
                  ? 'bg-accent-subtle text-accent-text'
                  : 'text-muted hover:text-foreground hover:bg-surface'
              }`
            }
          >
            {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
            {!collapsed && (
              <span className="truncate flex-1">{route.nav.label}</span>
            )}
            {!collapsed && badgeCount > 0 && (
              <Badge
                variant="accent"
                className="font-mono tabular-nums"
                aria-label={badgeLabel}
              >
                {badgeCount}
              </Badge>
            )}
            {collapsed && badgeCount > 0 && (
              <span className="sr-only">({badgeLabel})</span>
            )}
          </NavLink>
        );

        if (collapsed) {
          return (
            <Tooltip
              key={route.path}
              content={
                badgeCount > 0
                  ? `${route.nav.label} (${badgeCount})`
                  : route.nav.label
              }
              side="right"
            >
              {link}
            </Tooltip>
          );
        }

        return link;
      })}
    </nav>
  );
}

export function AppLayout({ children }) {
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebarCollapsed = useUiStore((s) => s.toggleSidebarCollapsed);
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((s) => s.setMobileSidebarOpen);

  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const resetProfileState = useProfileStore((s) => s.resetProfileState);
  const resetProjectState = useProjectStore((s) => s.resetProjectState);
  const resetResumeState = useResumeStore((s) => s.resetResumeState);
  const resetAssessmentState = useAssessmentStore((s) => s.resetAssessmentState);
  const resetRoadmapState = useRoadmapStore((s) => s.resetRoadmapState);
  const resetMatchState = useMatchStore((s) => s.resetMatchState);
  const resetConnectionState = useConnectionStore((s) => s.resetConnectionState);
  const resetChatState = useChatStore((s) => s.resetChatState);
  const resetJobState = useJobStore((s) => s.resetJobState);
  const resetMentoringState = useMentoringStore((s) => s.resetMentoringState);
  const resetSessionState = useSessionStore((s) => s.resetSessionState);
  const resetOpportunityState = useOpportunityStore(
    (s) => s.resetOpportunityState,
  );
  const resetApplicationState = useApplicationStore(
    (s) => s.resetApplicationState,
  );
  const resetNotificationState = useNotificationStore(
    (s) => s.resetNotificationState,
  );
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
  const isChatRoute = location.pathname.startsWith('/chat');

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
        resetProfileState();
        resetProjectState();
        resetResumeState();
        resetAssessmentState();
        resetRoadmapState();
        resetMatchState();
        resetConnectionState();
        resetChatState();
        resetJobState();
        resetMentoringState();
        resetSessionState();
        resetOpportunityState();
        resetApplicationState();
        resetNotificationState();
        useAdminStore.getState().resetAdminState();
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
    resetProfileState,
    resetProjectState,
    resetResumeState,
    resetAssessmentState,
    resetRoadmapState,
    resetMatchState,
    resetConnectionState,
    resetChatState,
    resetJobState,
    resetMentoringState,
    resetSessionState,
    resetOpportunityState,
    resetApplicationState,
    resetNotificationState,
    logout,
    addToast,
    navigate,
  ]);

  const handleLogout = () => {
    lastFocusRefreshAt = 0;
    resetProfileState();
    resetProjectState();
    resetResumeState();
    resetAssessmentState();
    resetRoadmapState();
    resetMatchState();
    resetConnectionState();
    resetChatState();
    resetJobState();
    resetMentoringState();
    resetSessionState();
    resetOpportunityState();
    resetApplicationState();
    resetNotificationState();
    useAdminStore.getState().resetAdminState();
    logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Sidebar"
        className={`hidden lg:flex flex-col shrink-0 border-r border-border-subtle bg-surface transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div
          className={`h-16 border-b border-border-subtle flex items-center shrink-0 ${
            sidebarCollapsed ? 'justify-center px-2' : 'px-5'
          }`}
        >
          <Link
            to="/dashboard"
            aria-label="SkillSync dashboard"
            className="inline-flex items-center min-h-[40px] rounded-md"
          >
            <Logo collapsed={sidebarCollapsed} />
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto">
          <SidebarNavList
            collapsed={sidebarCollapsed}
            incomingPending={incomingPending}
            chatUnread={chatUnread}
            userRole={user?.role || ''}
          />
        </div>
      </aside>

      {/* Mobile slide-in Drawer sidebar */}
      <Drawer
        open={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
        side="left"
        title="SkillSync"
      >
        <SidebarNavList
          collapsed={false}
          incomingPending={incomingPending}
          chatUnread={chatUnread}
          userRole={user?.role || ''}
          onNavigate={() => setMobileSidebarOpen(false)}
        />
      </Drawer>

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 border-b border-border-subtle bg-background/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <IconButton
              aria-label="Open navigation menu"
              className="lg:hidden"
              onClick={() => setMobileSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </IconButton>

            <IconButton
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex"
              onClick={toggleSidebarCollapsed}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
              )}
            </IconButton>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {user && <GlobalSearch />}
            {user && <NotificationBell />}
            <ThemeToggle />
            {user && (
              <Dropdown
                align="right"
                trigger={
                  <button
                    type="button"
                    aria-label="Account menu"
                    className="inline-flex items-center gap-2.5 min-h-[40px] pl-1.5 pr-2.5 py-1 rounded-md border border-border bg-surface-raised hover:bg-surface transition-colors duration-150 cursor-pointer"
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
                    label: 'Profile & Settings',
                    icon: <User className="h-4 w-4" />,
                    onClick: () => navigate('/profile'),
                  },
                  {
                    id: 'logout',
                    label: 'Log out',
                    icon: <LogOut className="h-4 w-4" />,
                    danger: true,
                    onClick: handleLogout,
                  },
                ]}
              />
            )}
          </div>
        </header>

        <main
          className={
            isChatRoute
              ? 'flex-1 w-full min-h-0 overflow-hidden'
              : 'flex-1 w-full p-4 sm:p-6 lg:p-8'
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
