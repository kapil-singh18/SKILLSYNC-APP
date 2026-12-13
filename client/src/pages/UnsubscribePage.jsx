import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, MailX } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { unsubscribeEmailApi } from '../api/notifications';
import { Button, Card, CardContent, Spinner } from '../components/ui';
import { useAuthStore } from '../store/authStore';

export default function UnsubscribePage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();
  const user = useAuthStore((s) => s.user);
  const submittedTokenRef = useRef(null);

  const [status, setStatus] = useState(token ? 'loading' : 'error'); // loading | success | error
  const [errorMessage, setErrorMessage] = useState(
    token ? '' : 'This unsubscribe link is invalid or has expired.',
  );

  useEffect(() => {
    if (!token) {
      return undefined;
    }

    if (submittedTokenRef.current === token) {
      return undefined;
    }
    submittedTokenRef.current = token;

    let active = true;
    unsubscribeEmailApi(token)
      .then(() => {
        if (!active) return;
        setStatus('success');
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setErrorMessage(
          err?.message || 'This unsubscribe link is invalid or has expired.',
        );
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card variant="raised">
        <CardContent className="py-8 flex flex-col items-center text-center gap-4">
          {status === 'loading' && (
            <>
              <Spinner size="lg" label="Updating email preferences" />
              <div className="flex flex-col gap-1">
                <h1 className="font-display text-xl font-semibold text-foreground">
                  Updating your preferences
                </h1>
                <p className="text-sm text-muted">
                  Please wait while we turn off notification emails for your account.
                </p>
              </div>
            </>
          )}

          {status === 'success' && (
            <>
              <span className="h-12 w-12 rounded-full bg-success-subtle text-success-foreground flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1.5">
                <h1 className="font-display text-xl font-semibold text-foreground">
                  Email notifications turned off
                </h1>
                <p className="text-sm text-muted leading-relaxed">
                  You will no longer receive notification emails from SkillSync. Essential account security emails are still sent when needed.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {user ? (
                  <Link to="/profile?tab=notifications">
                    <Button type="button" variant="primary" size="sm">
                      Manage notification settings
                    </Button>
                  </Link>
                ) : (
                  <Link to="/login">
                    <Button type="button" variant="primary" size="sm">
                      Sign in to manage settings
                    </Button>
                  </Link>
                )}
                <Link to="/">
                  <Button type="button" variant="ghost" size="sm">
                    Back to home
                  </Button>
                </Link>
              </div>
            </>
          )}

          {status === 'error' && (
            <>
              <span className="h-12 w-12 rounded-full bg-danger-subtle text-danger-text flex items-center justify-center">
                {token ? (
                  <AlertCircle className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <MailX className="h-6 w-6" aria-hidden="true" />
                )}
              </span>
              <div className="flex flex-col gap-1.5">
                <h1 className="font-display text-xl font-semibold text-foreground">
                  Unable to unsubscribe
                </h1>
                <p className="text-sm text-muted leading-relaxed">
                  {errorMessage}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {user ? (
                  <Link to="/profile?tab=notifications">
                    <Button type="button" variant="primary" size="sm">
                      Manage notification settings
                    </Button>
                  </Link>
                ) : (
                  <Link to="/login">
                    <Button type="button" variant="primary" size="sm">
                      Sign in
                    </Button>
                  </Link>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
