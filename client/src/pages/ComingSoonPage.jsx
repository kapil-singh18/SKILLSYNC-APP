import { Link, useLocation } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { Button } from '../components/ui';

export default function ComingSoonPage() {
  const { pathname } = useLocation();
  const label =
    pathname === '/login'
      ? 'Sign in'
      : pathname === '/register'
        ? 'Create account'
        : 'This page';

  return (
    <div className="mx-auto max-w-xl px-4 sm:px-6 py-24 sm:py-32 text-center flex flex-col items-center gap-5">
      <div
        className="h-12 w-12 rounded-lg bg-surface border border-border flex items-center justify-center text-accent-text"
        aria-hidden="true"
      >
        <Clock className="h-6 w-6" />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-muted">404 · Coming soon</span>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
          {label} is arriving next
        </h1>
        <p className="text-base text-muted leading-relaxed">
          Account authentication and onboarding are scheduled for the next
          module. In the meantime, explore the platform overview or preview the
          workspace shell.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link to="/">
          <Button variant="primary">Back to home</Button>
        </Link>
        <Link to="/dashboard">
          <Button variant="secondary">Open workspace</Button>
        </Link>
      </div>
    </div>
  );
}
