import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

const ANCHOR_LINKS = [
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/#connect', label: 'Connect' },
  { href: '/#learn', label: 'Learn' },
  { href: '/#build', label: 'Build' },
  { href: '/#work', label: 'Work' },
  { href: '/#faq', label: 'FAQ' },
];

const SUPPORT_EMAIL = String(import.meta.env.VITE_SUPPORT_EMAIL || '').trim();

export function PublicLayout({ children }) {
  const status = useAuthStore((s) => s.status);
  const isAuthenticated = status === 'authenticated';

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-accent focus:text-accent-foreground focus:shadow-md"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 h-16 border-b border-border-subtle bg-background/85 backdrop-blur-md">
        <div className="mx-auto max-w-7xl h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-8">
          <Link
            to="/"
            aria-label="SkillSync home"
            className="inline-flex items-center min-h-[40px] rounded-md whitespace-nowrap shrink-0"
          >
            <Logo variant="inline" size="md" />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-muted"
          >
            {ANCHOR_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="hover:text-foreground transition-colors duration-150 whitespace-nowrap shrink-0 py-2"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-md text-sm font-medium bg-accent text-accent-foreground hover:bg-accent-hover shadow-sm transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                Open dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center min-h-[40px] px-3 sm:px-4 py-2 rounded-md text-sm font-medium bg-surface-raised border border-border text-foreground hover:bg-surface transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center min-h-[40px] px-3 sm:px-4 py-2 rounded-md text-sm font-medium bg-accent text-accent-foreground hover:bg-accent-hover shadow-sm transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 w-full">
        {children}
      </main>

      <footer className="border-t border-border-subtle bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-muted">
          <Link to="/" aria-label="SkillSync home" className="inline-flex items-center">
            <Logo variant="inline" size="sm" />
          </Link>
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <Link
              to="/terms"
              className="hover:text-foreground transition-colors duration-150 min-h-[40px] inline-flex items-center px-2"
            >
              Terms
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              to="/privacy"
              className="hover:text-foreground transition-colors duration-150 min-h-[40px] inline-flex items-center px-2"
            >
              Privacy
            </Link>
            {SUPPORT_EMAIL && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="hover:text-foreground transition-colors duration-150 min-h-[40px] inline-flex items-center px-2"
                >
                  Contact
                </a>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
