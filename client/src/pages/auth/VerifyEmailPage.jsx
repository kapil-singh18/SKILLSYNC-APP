import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Logo } from '../../components/layout/Logo';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Spinner,
} from '../../components/ui';
import { forgotPasswordClientSchema } from '../../features/auth/authSchemas';
import { useAuthStore } from '../../store/authStore';
import { useToastStore } from '../../store/toastStore';

const COOLDOWN_SECONDS = 60;

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const verifyEmail = useAuthStore((s) => s.verifyEmail);
  const resendVerification = useAuthStore((s) => s.resendVerification);
  const addToast = useToastStore((s) => s.addToast);

  const attemptedRef = useRef(false);
  const [phase, setPhase] = useState(token ? 'loading' : 'error');
  const [message, setMessage] = useState(
    token ? 'Verifying your email address...' : 'Verification link is missing or invalid.',
  );

  const [resendEmail, setResendEmail] = useState('');
  const [resendError, setResendError] = useState('');
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!token || attemptedRef.current) return;
    attemptedRef.current = true;

    verifyEmail({ token })
      .then((res) => {
        setPhase('success');
        setMessage(res.message || 'Your email address has been verified.');
      })
      .catch((err) => {
        setPhase('error');
        setMessage(err.message || 'Verification link is invalid or has expired.');
      });
  }, [token, verifyEmail]);

  const handleResend = async (event) => {
    event.preventDefault();
    const parsed = forgotPasswordClientSchema.safeParse({ email: resendEmail });
    if (!parsed.success) {
      setResendError(parsed.error.issues[0]?.message || 'Enter a valid email');
      return;
    }

    setResendError('');
    setResending(true);
    try {
      await resendVerification({ email: parsed.data.email });
      setCooldown(COOLDOWN_SECONDS);
      addToast({
        variant: 'success',
        title: 'Verification email sent',
        description: 'Check your inbox for a fresh verification link.',
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not resend email',
        description: err.message || 'Please try again shortly.',
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-20">
      <div className="flex justify-center mb-6">
        <Logo variant="stacked" size="md" />
      </div>
      <Card variant="raised">
        {phase === 'loading' && (
          <CardContent className="py-12 flex flex-col items-center text-center gap-4">
            <Spinner size="lg" label="Verifying email" />
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-lg font-semibold text-foreground">
                Verifying your email
              </h1>
              <p className="text-sm text-muted">{message}</p>
            </div>
          </CardContent>
        )}

        {phase === 'success' && (
          <>
            <CardHeader>
              <div
                className="h-11 w-11 rounded-lg bg-success-subtle text-success-foreground flex items-center justify-center mb-2"
                aria-hidden="true"
              >
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <CardTitle>Email verified</CardTitle>
              <CardDescription>{message}</CardDescription>
            </CardHeader>
            <CardContent className="pb-6">
              <Link to="/login" className="block">
                <Button variant="primary" className="w-full">
                  Log in
                </Button>
              </Link>
            </CardContent>
          </>
        )}

        {phase === 'error' && (
          <>
            <CardHeader>
              <div
                className="h-11 w-11 rounded-lg bg-danger-subtle text-danger-text flex items-center justify-center mb-2"
                aria-hidden="true"
              >
                <AlertCircle className="h-5 w-5" />
              </div>
              <CardTitle>Verification failed</CardTitle>
              <CardDescription>{message}</CardDescription>
            </CardHeader>
            <CardContent className="pb-6">
              <form onSubmit={handleResend} noValidate className="flex flex-col gap-3">
                <Input
                  label="Email address"
                  type="email"
                  placeholder="alex@example.com"
                  value={resendEmail}
                  onChange={(e) => {
                    setResendEmail(e.target.value);
                    if (resendError) setResendError('');
                  }}
                  error={resendError}
                  disabled={resending}
                  required
                />
                <Button
                  type="submit"
                  variant="primary"
                  loading={resending}
                  disabled={cooldown > 0}
                  className="w-full"
                >
                  {cooldown > 0
                    ? `Resend available in ${cooldown}s`
                    : 'Resend verification email'}
                </Button>
              </form>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}
