import { Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { PageSkeleton } from './components/layout/PageSkeleton';
import { PublicLayout } from './components/layout/PublicLayout';
import { ToastViewport } from './components/ui';
import { routeRegistry } from './lib/routes';
import NotFoundPage from './pages/NotFoundPage';

function withLayout(layout, element) {
  if (layout === 'app') {
    return <AppLayout>{element}</AppLayout>;
  }
  return <PublicLayout>{element}</PublicLayout>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            {routeRegistry.map((route) => {
              const RouteComponent = route.element;
              return (
                <Route
                  key={route.path}
                  path={route.path}
                  element={withLayout(route.layout, <RouteComponent />)}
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
