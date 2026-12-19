import { Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { registerUnauthorizedHandler } from './api/http';
import {
  GuestRoute,
  HomeLandingGate,
  ProtectedRoute,
  RoleRoute,
} from './components/auth/RouteGuards';
import { AppLayout } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { PageSkeleton } from './components/layout/PageSkeleton';
import { PublicLayout } from './components/layout/PublicLayout';
import { ToastViewport } from './components/ui';
import { routeRegistry } from './lib/routes';
import NotFoundPage from './pages/NotFoundPage';
import { useAdminStore } from './store/adminStore';
import { useApplicationStore } from './store/applicationStore';
import { useAuthStore } from './store/authStore';
import { useChatStore } from './store/chatStore';
import { useDashboardStore } from './store/dashboardStore';
import { useJobStore } from './store/jobStore';
import { useMentoringStore } from './store/mentoringStore';
import { useNotificationStore } from './store/notificationStore';
import { useOpportunityStore } from './store/opportunityStore';
import { useProjectStore } from './store/projectStore';
import { useResumeStore } from './store/resumeStore';
import { useSessionStore } from './store/sessionStore';
import { useToastStore } from './store/toastStore';

function withLayout(layout, element) {
  if (layout === 'app') {
    return <AppLayout>{element}</AppLayout>;
  }
  return <PublicLayout>{element}</PublicLayout>;
}

function withGuard(route, element) {
  if (route.guard === 'home') {
    return <HomeLandingGate>{element}</HomeLandingGate>;
  }
  if (route.guard === 'protected') {
    return <ProtectedRoute>{element}</ProtectedRoute>;
  }
  if (route.guard === 'guest') {
    return <GuestRoute>{element}</GuestRoute>;
  }
  if (route.guard === 'role') {
    return (
      <RoleRoute allowedRoles={route.roles || []}>{element}</RoleRoute>
    );
  }
  return element;
}

function AuthSessionBridge() {
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const logout = useAuthStore((s) => s.logout);
  const addToast = useToastStore((s) => s.addToast);
  const navigate = useNavigate();

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      const hadToken = Boolean(useAuthStore.getState().token);
      useApplicationStore.getState().resetApplicationState();
      useChatStore.getState().resetChatState();
      useJobStore.getState().resetJobState();
      useMentoringStore.getState().resetMentoringState();
      useNotificationStore.getState().resetNotificationState();
      useOpportunityStore.getState().resetOpportunityState();
      useProjectStore.getState().resetProjectState();
      useResumeStore.getState().resetResumeState();
      useSessionStore.getState().resetSessionState();
      useAdminStore.getState().resetAdminState();
      useDashboardStore.getState().resetDashboardState();
      logout();
      if (hadToken) {
        addToast({
          variant: 'warning',
          title: 'Your session expired',
          description: 'Please sign in again to continue.',
        });
      }
      navigate('/login', { replace: true });
    });

    return () => registerUnauthorizedHandler(null);
  }, [logout, addToast, navigate]);

  return null;
}

const INDEXABLE_PUBLIC_PATHS = new Set(['/', '/terms', '/privacy']);

function RouteSeoBridge() {
  const { pathname } = useLocation();

  useEffect(() => {
    const robotsContent = INDEXABLE_PUBLIC_PATHS.has(pathname)
      ? 'index, follow'
      : 'noindex, nofollow';

    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute('content', robotsContent);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', `${window.location.origin}${pathname}`);
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <RouteSeoBridge />
        <AuthSessionBridge />
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            {routeRegistry.map((route) => {
              const RouteComponent = route.element;
              return (
                <Route
                  key={route.path}
                  path={route.path}
                  element={withGuard(
                    route,
                    withLayout(route.layout, <RouteComponent />),
                  )}
                />
              );
            })}
            <Route
              path="*"
              element={
                <PublicLayout>
                  <NotFoundPage />
                </PublicLayout>
              }
            />
          </Routes>
        </Suspense>
        <ToastViewport />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
