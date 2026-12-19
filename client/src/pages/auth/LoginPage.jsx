import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { Logo } from '../../components/layout/Logo';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from '../../components/ui';
import {
  loginClientSchema,
  mapApiFieldErrors,
  mapZodErrors,
} from '../../features/auth/authSchemas';
import { useAuthStore } from '../../store/authStore';
import { useToastStore } from '../../store/toastStore';

const COOLDOWN_SECONDS = 60;

function formatRetryTime(seconds) {
  if (!seconds || seconds <= 0) return 'shortly';
  if (seconds < 60) return `${seconds} second(s)`;
  const mins = Math.ceil(seconds / 60);
  return `${mins} minute(s)`;
}

export default function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const resendVerification = useAuthStore((s) => s.resendVerification);
  const addToast = useToastStore((s) => s.addToast);
  const navigate = useNavigate();
  const location = useLocation();

  const rawFrom = location.state?.from?.pathname;
  const redirectTo =
    typeof rawFrom === 'string' &&
    rawFrom.startsWith('/') &&
    !rawFrom.startsWith('//') &&
    !rawFrom.includes('\\')
      ? rawFrom
      : '/dashboard';

  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [lockRetrySeconds, setLockRetrySeconds] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(
      () => setResendCooldown((prev) => Math.max(0, prev - 1)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleChange = (field) => (event) => {
    const nextValue = event.target.value;
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (formError) {
      setFormError('');
      setErrorCode('');
      setLockRetrySeconds(0);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    setErrorCode('');
    setLockRetrySeconds(0);

    const parsed = loginClientSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(mapZodErrors(parsed.error));
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await login({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const apiFields = mapApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) {
        setErrors(apiFields);
      }
      setErrorCode(err.code || '');
      if (err.code === 'ACCOUNT_LOCKED' && err.details?.retryAfterSeconds) {
        setLockRetrySeconds(err.details.retryAfterSeconds);
      }
      setFormError(err.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!values.email.trim() || resendCooldown > 0 || resending) return;
    setResending(true);
    try {
      await resendVerification({ email: values.email.trim().toLowerCase() });
      setResendCooldown(COOLDOWN_SECONDS);
      addToast({
        variant: 'success',
        title: 'Verification email sent',
        description: 'Check your inbox to verify your email address.',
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
        <CardHeader>
          <CardTitle>Welcome back</CardTitle>
          <CardDescription>
            Sign in to your SkillSync workspace.
          </CardDescription>
        </CardHeader>

        <CardContent className="pb-6">
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            {formError && (
              <div
                role="alert"
                className="rounded-md bg-danger-subtle border border-danger/30 p-3.5 text-sm text-danger-text flex flex-col gap-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {errorCode === 'ACCOUNT_LOCKED' && lockRetrySeconds > 0
                      ? `Too many failed sign-in attempts. Try again in ${formatRetryTime(lockRetrySeconds)}.`
                      : formError}
                  </span>
                </div>

                {errorCode === 'EMAIL_NOT_VERIFIED' && (
                  <div className="pl-6">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={resending}
                      disabled={resendCooldown > 0}
                      onClick={handleResendVerification}
                    >
                      {resendCooldown > 0
                        ? `Resend available in ${resendCooldown}s`
                        : 'Resend verification email'}
                    </Button>
                  </div>
                )}
              </div>
            )}

            <Input
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="alex@example.com"
              value={values.email}
              onChange={handleChange('email')}
              error={errors.email}
              disabled={submitting}
              required
            />

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="text-sm font-medium text-foreground"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-accent-text hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={values.password}
                onChange={handleChange('password')}
                error={errors.password}
                disabled={submitting}
                required
                className="pr-11"
                rightElement={
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="inline-flex items-center justify-center h-8 w-8 rounded-sm text-muted hover:text-foreground cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                }
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              className="w-full mt-2"
            >
              Log in
            </Button>

            <p className="text-center text-sm text-muted pt-1">
              New to SkillSync?{' '}
              <Link
                to="/register"
                className="text-accent-text font-medium hover:underline"
              >
                Create an account
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
