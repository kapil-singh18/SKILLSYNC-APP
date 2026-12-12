import { lazy } from 'react';
import { LayoutDashboard, User } from 'lucide-react';

const LandingPage = lazy(() => import('../pages/LandingPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const PublicProfilePage = lazy(() => import('../pages/PublicProfilePage'));
const TermsPage = lazy(() => import('../pages/TermsPage'));
const PrivacyPage = lazy(() => import('../pages/PrivacyPage'));
const LoginPage = lazy(() => import('../pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage'));
const VerifyEmailPage = lazy(() => import('../pages/auth/VerifyEmailPage'));
const ForgotPasswordPage = lazy(() => import('../pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('../pages/auth/ResetPasswordPage'));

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
    path: '/u/:id',
    element: PublicProfilePage,
    layout: 'app',
    guard: 'protected',
    enabled: true,
    nav: null,
  },
];

export function getEnabledAppNavRoutes() {
  return routeRegistry.filter(
    (route) => route.layout === 'app' && route.enabled && route.nav?.enabled,
  );
}
