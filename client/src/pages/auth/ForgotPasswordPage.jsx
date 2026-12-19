import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, MailCheck } from 'lucide-react';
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
  forgotPasswordClientSchema,
  mapZodErrors,
} from '../../features/auth/authSchemas';
import { useAuthStore } from '../../store/authStore';

export default function ForgotPasswordPage() {
  const forgotPassword = useAuthStore((s) => s.forgotPassword);

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    const parsed = forgotPasswordClientSchema.safeParse({ email });
    if (!parsed.success) {
      const mapped = mapZodErrors(parsed.error);
      setError(mapped.email || 'Enter a valid email address');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await forgotPassword({ email: parsed.data.email });
      setSubmitted(true);
    } catch (err) {
      setFormError(err.message || 'Unable to process your request right now.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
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
              If an account exists for <span className="text-foreground font-medium">{email.trim().toLowerCase()}</span>, we sent a password reset link.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pb-6">
            <p className="text-sm text-muted leading-relaxed">
              The reset link expires in 30 minutes. Check your spam folder if
              you do not see it shortly.
            </p>
            <Link to="/login" className="block">
              <Button variant="primary" className="w-full">
                Back to log in
              </Button>
            </Link>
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
          <CardTitle>Reset your password</CardTitle>
          <CardDescription>
            Enter the email address for your account and we will send a reset link.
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
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="alex@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError('');
                if (formError) setFormError('');
              }}
              error={error}
              disabled={submitting}
              required
            />

            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              className="w-full mt-1"
            >
              Send reset link
            </Button>

            <p className="text-center text-sm text-muted pt-1">
              Remembered your password?{' '}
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
