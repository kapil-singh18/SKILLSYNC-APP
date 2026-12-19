import { Loader2 } from 'lucide-react';
import { Logo } from './Logo';

export function SplashScreen({ label = 'Loading SkillSync...' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="min-h-[100dvh] w-full flex flex-col items-center justify-center gap-6 bg-background text-foreground px-4"
    >
      <Logo variant="stacked" size="lg" />
      <div className="flex items-center gap-2 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  );
}
