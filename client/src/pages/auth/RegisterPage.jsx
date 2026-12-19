import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, MailCheck } from 'lucide-react';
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
  mapApiFieldErrors,
  mapZodErrors,
  registerClientSchema,
} from '../../features/auth/authSchemas';
import { PasswordRuleHints } from '../../features/auth/PasswordRuleHints';
import { useAuthStore } from '../../store/authStore';
import { useToastStore } from '../../store/toastStore';

const COOLDOWN_SECONDS = 60;

export default function RegisterPage() {
  const register = useAuthStore((s) => s.register);
  const resendVerification = useAuthStore((s) => s.resendVerification);
  const addToast = useToastStore((s) => s.addToast);

  const [values, setValues] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [registeredState, setRegisteredState] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleChange = (field) => (event) => {
    const nextValue = event.target.value;
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (formError) setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    const parsed = registerClientSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(mapZodErrors(parsed.error));
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const result = await register({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      });

      setRegisteredState({
        email: parsed.data.email,
        emailSent: result.emailSent !== false,
        message: result.message,
      });
      setCooldown(result.emailSent !== false ? COOLDOWN_SECONDS : 0);
    } catch (err) {
      const apiFields = mapApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) {
        setErrors(apiFields);
      }
      setFormError(err.message || 'Could not create your account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!registeredState?.email || cooldown > 0 || resending) return;
    setResending(true);
    try {
      await resendVerification({ email: registeredState.email });
      setRegisteredState((prev) => ({
        ...prev,
        emailSent: true,
        message: 'A fresh verification email has been sent.',
      }));
      setCooldown(COOLDOWN_SECONDS);
      addToast({
        variant: 'success',
        title: 'Verification email sent',
        description: 'Check your inbox for the verification link.',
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

  if (registeredState) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 sm:py-20">
        <div className="flex justify-center mb-6">
          <Logo variant="stacked" size="md" />
        </div>
        <Card variant="raised">
          <CardHeader>
            <div
              className="h-11 w-11 rounded-lg bg-accent-subtle text-accent-text flex items-center justify-center mb-2"
              aria-hidden="true"
            >
              <MailCheck className="h-5 w-5" />
            </div>
            <CardTitle>Check your email</CardTitle>
            <CardDescription>
              We registered <span className="text-foreground font-medium">{registeredState.email}</span>.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 pb-6">
            {!registeredState.emailSent ? (
              <div
                role="alert"
                className="rounded-md bg-warning-subtle border border-warning/30 p-3.5 text-xs text-warning-foreground flex items-start gap-2.5"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Your account was created, but we could not send the
                  verification email right now. Click Resend below to try again.
                </span>
              </div>
            ) : (
              <p className="text-sm text-muted leading-relaxed">
                Open the verification link in your inbox to activate your
                account. The link expires in 24 hours.
              </p>
            )}

            <Button
              variant="primary"
              className="w-full"
              loading={resending}
              disabled={cooldown > 0}
              onClick={handleResend}
            >
              {cooldown > 0
                ? `Resend available in ${cooldown}s`
                : 'Resend verification email'}
            </Button>

            <div className="text-center text-sm text-muted pt-1">
              Already verified?{' '}
              <Link
                to="/login"
                className="text-accent-text font-medium hover:underline"
              >
                Log in
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-20">
      <div className="flex justify-center mb-6">
        <Logo variant="stacked" size="md" />
      </div>
      <Card variant="raised">
        <CardHeader>
          <CardTitle>Create your account</CardTitle>
          <CardDescription>
            Join SkillSync to learn with peers and verify your skills.
          </CardDescription>
        </CardHeader>

        <CardContent className="pb-6">
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            {formError && (
              <div
                role="alert"
                className="rounded-md bg-danger-subtle border border-danger/30 p-3 text-sm text-danger-text flex items-start gap-2.5"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <Input
              label="Full name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Alex Rivera"
              value={values.name}
              onChange={handleChange('name')}
              error={errors.name}
              disabled={submitting}
              required
            />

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
              <Input
                label="Password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Create a strong password"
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
              <PasswordRuleHints
                password={values.password}
                email={values.email}
              />
            </div>

            <Input
              label="Confirm password"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={values.confirmPassword}
              onChange={handleChange('confirmPassword')}
              error={errors.confirmPassword}
              disabled={submitting}
              required
            />

            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={submitting}
              className="w-full mt-2"
            >
              Sign up
            </Button>

            <p className="text-center text-sm text-muted pt-1">
              Already have an account?{' '}
              <Link
                to="/login"
                className="text-accent-text font-medium hover:underline"
              >
                Log in
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
