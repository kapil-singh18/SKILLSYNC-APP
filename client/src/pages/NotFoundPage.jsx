import { Link } from 'react-router-dom';
import { Logo } from '../components/layout/Logo';
import { Button } from '../components/ui';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 sm:px-6 py-24 sm:py-32 text-center flex flex-col items-center gap-5">
      <Logo variant="stacked" size="md" className="mb-1" />
      <span className="text-xs font-mono text-accent-text">404</span>
      <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
        Page not found
      </h1>
      <p className="text-base text-muted leading-relaxed">
        The page you requested could not be found. Check the address or return
        to SkillSync home.
      </p>
      <div className="pt-2">
        <Link to="/">
          <Button variant="primary">Back to home</Button>
        </Link>
      </div>
    </div>
  );
}
