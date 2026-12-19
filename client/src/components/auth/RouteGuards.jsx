import { Navigate, useLocation } from 'react-router-dom';
import { SplashScreen } from '../layout/SplashScreen';
import { PageSkeleton } from '../layout/PageSkeleton';
import { useAuthStore } from '../../store/authStore';
import NotFoundPage from '../../pages/NotFoundPage';

export function HomeLandingGate({ children }) {
  const token = useAuthStore((s) => s.token);
  const status = useAuthStore((s) => s.status);

  if (token && (status === 'idle' || status === 'loading')) {
    return <SplashScreen />;
  }

  if (status === 'authenticated') {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export function ProtectedRoute({ children }) {
  const token = useAuthStore((s) => s.token);
  const status = useAuthStore((s) => s.status);
  const location = useLocation();

  if (token && (status === 'idle' || status === 'loading')) {
    return <SplashScreen />;
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export function GuestRoute({ children }) {
  const token = useAuthStore((s) => s.token);
  const status = useAuthStore((s) => s.status);

  if (token && (status === 'idle' || status === 'loading')) {
    return <PageSkeleton />;
  }

  if (status === 'authenticated') {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export function RoleRoute({ allowedRoles = [], children }) {
  const token = useAuthStore((s) => s.token);
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (token && (status === 'idle' || status === 'loading')) {
    return <SplashScreen />;
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!allowedRoles.includes(user?.role)) {
    return <NotFoundPage />;
  }

  return children;
}
