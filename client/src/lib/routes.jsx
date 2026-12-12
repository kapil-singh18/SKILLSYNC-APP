import { lazy } from 'react';
import { LayoutDashboard } from 'lucide-react';

const LandingPage = lazy(() => import('../pages/LandingPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const TermsPage = lazy(() => import('../pages/TermsPage'));
const PrivacyPage = lazy(() => import('../pages/PrivacyPage'));
const ComingSoonPage = lazy(() => import('../pages/ComingSoonPage'));

/**
 * Central route registry.
 * Sidebar navigation is generated strictly from entries with layout === 'app' and nav.enabled === true.
 */
export const routeRegistry = [
  {
    path: '/',
    element: LandingPage,
    layout: 'public',
    enabled: true,
    nav: null,
  },
  {
    path: '/terms',
    element: TermsPage,
    layout: 'public',
    enabled: true,
    nav: null,
  },
  {
    path: '/privacy',
    element: PrivacyPage,
    layout: 'public',
    enabled: true,
    nav: null,
  },
  {
    path: '/login',
    element: ComingSoonPage,
    layout: 'public',
    enabled: false,
    nav: null,
  },
  {
    path: '/register',
    element: ComingSoonPage,
    layout: 'public',
    enabled: false,
    nav: null,
  },
  {
    path: '/dashboard',
    element: DashboardPage,
    layout: 'app',
    enabled: true,
    nav: {
      label: 'Dashboard',
      icon: LayoutDashboard,
      enabled: true,
    },
  },
];

export function getEnabledAppNavRoutes() {
  return routeRegistry.filter(
    (route) => route.layout === 'app' && route.enabled && route.nav?.enabled,
  );
}
