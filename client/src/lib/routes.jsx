import { lazy } from 'react';
import {
  Award,
  Briefcase,
  CalendarClock,
  ClipboardList,
  Compass,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Map as MapIcon,
  MessageSquare,
  Shield,
  Users,
} from 'lucide-react';

const LandingPage = lazy(() => import('../pages/LandingPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));
const PublicProfilePage = lazy(() => import('../pages/PublicProfilePage'));
const AssessmentsPage = lazy(() => import('../pages/AssessmentsPage'));
const AssessmentAttemptPage = lazy(() => import('../pages/AssessmentAttemptPage'));
const AssessmentResultPage = lazy(() => import('../pages/AssessmentResultPage'));
const RoadmapsPage = lazy(() => import('../pages/RoadmapsPage'));
const RoadmapDetailPage = lazy(() => import('../pages/RoadmapDetailPage'));
const NetworkPage = lazy(() => import('../pages/NetworkPage'));
const SessionsPage = lazy(() => import('../pages/SessionsPage'));
const BookSessionPage = lazy(() => import('../pages/BookSessionPage'));
const ChatPage = lazy(() => import('../pages/ChatPage'));
const ProjectsPage = lazy(() => import('../pages/ProjectsPage'));
const ProjectDetailPage = lazy(() => import('../pages/ProjectDetailPage'));
const ResumePage = lazy(() => import('../pages/ResumePage'));
const ResumeAnalysisPage = lazy(() => import('../pages/ResumeAnalysisPage'));
const JobsPage = lazy(() => import('../pages/JobsPage'));
const OpportunitiesPage = lazy(() => import('../pages/OpportunitiesPage'));
const OpportunityDetailPage = lazy(() => import('../pages/OpportunityDetailPage'));
const ManageOpportunityPage = lazy(() => import('../pages/ManageOpportunityPage'));
const ApplicationsPage = lazy(() => import('../pages/ApplicationsPage'));
const NotificationsPage = lazy(() => import('../pages/NotificationsPage'));
const UnsubscribePage = lazy(() => import('../pages/UnsubscribePage'));
const TermsPage = lazy(() => import('../pages/TermsPage'));
const PrivacyPage = lazy(() => import('../pages/PrivacyPage'));
const LoginPage = lazy(() => import('../pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage'));
const VerifyEmailPage = lazy(() => import('../pages/auth/VerifyEmailPage'));
const ForgotPasswordPage = lazy(() => import('../pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('../pages/auth/ResetPasswordPage'));
const AdminPage = lazy(() => import('../pages/AdminPage'));

/**
 * Grouped sidebar navigation definitions.
 * Top-level order: Dashboard, Network, Collaborate, Learn, Career, (Admin for admins only).
 */
export const navGroupDefinitions = [
  {
    id: 'network',
    label: 'Network',
    icon: Users,
    order: 2,
    extraItems: [
      {
        id: 'network-discover',
        label: 'Discover',
        to: '/network',
        matchPath: '/network',
        matchTab: 'discover',
        isDefaultTab: true,
        order: 1,
      },
      {
        id: 'network-requests',
        label: 'Requests',
        to: '/network?tab=requests',
        matchPath: '/network',
        matchTab: 'requests',
        badgeKey: 'incomingPending',
        badgeLabel: 'incoming requests',
        order: 2,
      },
      {
        id: 'network-connections',
        label: 'Connections',
        to: '/network?tab=connections',
        matchPath: '/network',
        matchTab: 'connections',
        order: 3,
      },
    ],
  },
  {
    id: 'collaborate',
    label: 'Collaborate',
    icon: MessageSquare,
    order: 3,
  },
  {
    id: 'learn',
    label: 'Learn',
    icon: MapIcon,
    order: 4,
  },
  {
    id: 'career',
    label: 'Career',
    icon: Briefcase,
    order: 5,
  },
];

/**
 * Central route registry.
 * Sidebar navigation is generated strictly from entries with layout === 'app' and nav.enabled === true.
 */
export const routeRegistry = [
  {
    path: '/',
    element: LandingPage,
    layout: 'public',
    guard: 'home',
    enabled: true,
    nav: null,
  },
  {
    path: '/welcome',
    element: LandingPage,
    layout: 'public',
    guard: 'none',
    enabled: true,
    nav: null,
  },
  {
    path: '/terms',
    element: TermsPage,
    layout: 'public',
    guard: 'none',
    enabled: true,
    nav: null,
  },
  {
    path: '/privacy',
    element: PrivacyPage,
    layout: 'public',
    guard: 'none',
    enabled: true,
    nav: null,
  },
  {
    path: '/login',
    element: LoginPage,
    layout: 'public',
    guard: 'guest',
    enabled: true,
    nav: null,
  },
  {
    path: '/register',
    element: RegisterPage,
    layout: 'public',
    guard: 'guest',
    enabled: true,
    nav: null,
  },
  {
    path: '/verify-email',
    element: VerifyEmailPage,
    layout: 'public',
    guard: 'none',
    enabled: true,
    nav: null,
  },
  {
    path: '/forgot-password',
    element: ForgotPasswordPage,
    layout: 'public',
    guard: 'guest',
    enabled: true,
    nav: null,
  },
  {
    path: '/reset-password',
    element: ResetPasswordPage,
    layout: 'public',
    guard: 'none',
    enabled: true,
    nav: null,
  },
  {
    path: '/dashboard',
    element: DashboardPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Dashboard',
      icon: LayoutDashboard,
      enabled: true,
      order: 1,
    },
  },
  {
    path: '/profile',
    element: ProfilePage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/settings',
    element: SettingsPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/settings/:section',
    element: SettingsPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/assessments',
    element: AssessmentsPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Assessments',
      icon: Award,
      group: 'learn',
      order: 2,
      enabled: true,
    },
  },
  {
    path: '/assessments/attempt/:id',
    element: AssessmentAttemptPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/assessments/attempt/:id/result',
    element: AssessmentResultPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/roadmaps',
    element: RoadmapsPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Roadmaps',
      icon: MapIcon,
      group: 'learn',
      order: 1,
      enabled: true,
    },
  },
  {
    path: '/roadmaps/:id',
    element: RoadmapDetailPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/projects',
    element: ProjectsPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Projects',
      icon: FolderKanban,
      group: 'collaborate',
      order: 2,
      enabled: true,
    },
  },
  {
    path: '/projects/:id',
    element: ProjectDetailPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/resume',
    element: ResumePage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Resume',
      icon: FileText,
      group: 'career',
      order: 1,
      enabled: true,
    },
  },
  {
    path: '/resume/:id',
    element: ResumeAnalysisPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/jobs',
    element: JobsPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Jobs',
      icon: Briefcase,
      group: 'career',
      order: 2,
      enabled: true,
    },
  },
  {
    path: '/opportunities',
    element: OpportunitiesPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Opportunities',
      icon: Compass,
      group: 'career',
      order: 3,
      enabled: true,
    },
  },
  {
    path: '/opportunities/manage/:id',
    element: ManageOpportunityPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/opportunities/:id',
    element: OpportunityDetailPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/applications',
    element: ApplicationsPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Applications',
      icon: ClipboardList,
      group: 'career',
      order: 4,
      enabled: true,
    },
  },
  {
    path: '/network',
    element: NetworkPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Network',
      icon: Users,
      group: 'network',
      hiddenInGroup: true,
      enabled: true,
    },
  },
  {
    path: '/sessions',
    element: SessionsPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Sessions',
      icon: CalendarClock,
      group: 'learn',
      order: 3,
      enabled: true,
    },
  },
  {
    path: '/sessions/book/:mentorId',
    element: BookSessionPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/chat',
    element: ChatPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Chat',
      icon: MessageSquare,
      group: 'collaborate',
      order: 1,
      badgeKey: 'chatUnread',
      badgeLabel: 'unread messages',
      enabled: true,
    },
  },
  {
    path: '/u/:id',
    element: PublicProfilePage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/notifications',
    element: NotificationsPage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
  {
    path: '/unsubscribe',
    element: UnsubscribePage,
    layout: 'public',
    guard: 'none',
    enabled: true,
    nav: null,
  },
  {
    path: '/admin',
    element: AdminPage,
    layout: 'app',
    guard: 'role',
    roles: ['admin'],
    enabled: true,
    nav: {
      label: 'Admin',
      icon: Shield,
      order: 6,
      enabled: true,
      roles: ['admin'],
    },
  },
];

export function isRouteEnabledForRole(route, userRole) {
  if (!route || route.layout !== 'app' || !route.enabled || !route.nav?.enabled) {
    return false;
  }
  if (Array.isArray(route.nav.roles) && route.nav.roles.length > 0) {
    return Boolean(userRole && route.nav.roles.includes(userRole));
  }
  return true;
}

export function getEnabledAppNavRoutes(userRole) {
  return routeRegistry.filter((route) => isRouteEnabledForRole(route, userRole));
}

/**
 * Returns top-level sidebar entries (5 for learners/mentors, 6 for admins):
 * Dashboard, Network, Collaborate, Learn, Career, Admin (admins only).
 */
export function getSidebarNavTree(userRole) {
  const enabledRoutes = getEnabledAppNavRoutes(userRole);
  const groupItemsMap = new globalThis.Map();

  for (const def of navGroupDefinitions) {
    groupItemsMap.set(def.id, []);
  }

  const standalone = [];

  for (const route of enabledRoutes) {
    const groupId = route.nav.group;
    if (groupId && groupItemsMap.has(groupId)) {
      if (!route.nav.hiddenInGroup) {
        groupItemsMap.get(groupId).push({
          id: route.path,
          label: route.nav.label,
          to: route.path,
          matchPath: route.path,
          icon: route.nav.icon,
          badgeKey: route.nav.badgeKey || null,
          badgeLabel: route.nav.badgeLabel || '',
          order: route.nav.order ?? 99,
        });
      }
    } else {
      standalone.push({
        type: 'link',
        id: route.path,
        label: route.nav.label,
        to: route.path,
        matchPath: route.path,
        icon: route.nav.icon,
        badgeKey: route.nav.badgeKey || null,
        badgeLabel: route.nav.badgeLabel || '',
        order: route.nav.order ?? 99,
      });
    }
  }

  const groups = [];
  for (const def of navGroupDefinitions) {
    const enabledForGroup = enabledRoutes.filter(
      (r) => r.nav.group === def.id,
    );
    if (enabledForGroup.length === 0) continue;

    const children = [...(groupItemsMap.get(def.id) || [])];
    if (Array.isArray(def.extraItems)) {
      const allowedPaths = new Set(enabledForGroup.map((r) => r.path));
      for (const extra of def.extraItems) {
        if (allowedPaths.has(extra.matchPath)) {
          children.push({ ...extra });
        }
      }
    }

    children.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

    if (children.length > 0) {
      groups.push({
        type: 'group',
        id: def.id,
        label: def.label,
        icon: def.icon,
        order: def.order ?? 99,
        children,
      });
    }
  }

  return [...standalone, ...groups].sort(
    (a, b) => (a.order ?? 99) - (b.order ?? 99),
  );
}
