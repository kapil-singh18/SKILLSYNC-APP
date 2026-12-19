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
  Map,
  MessageSquare,
  Shield,
  User,
  Users,
} from 'lucide-react';

const LandingPage = lazy(() => import('../pages/LandingPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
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
 * Central route registry.
 * Sidebar navigation is generated strictly from entries with layout === 'app' and nav.enabled === true.
 */
export const routeRegistry = [
  {
    path: '/',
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
    },
  },
  {
    path: '/profile',
    element: ProfilePage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: {
      label: 'Profile',
      icon: User,
      enabled: true,
    },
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
      icon: Map,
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
      enabled: true,
      roles: ['admin'],
    },
  },
];

export function getEnabledAppNavRoutes(userRole) {
  return routeRegistry.filter((route) => {
    if (route.layout !== 'app' || !route.enabled || !route.nav?.enabled) {
      return false;
    }
    if (Array.isArray(route.nav.roles) && route.nav.roles.length > 0) {
      return Boolean(userRole && route.nav.roles.includes(userRole));
    }
    return true;
  });
}
