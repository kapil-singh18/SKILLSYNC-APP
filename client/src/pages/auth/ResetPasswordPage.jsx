import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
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
  resetPasswordClientSchema,
} from '../../features/auth/authSchemas';
import { PasswordRuleHints } from '../../features/auth/PasswordRuleHints';
import { useAuthStore } from '../../store/authStore';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const resetPassword = useAuthStore((s) => s.resetPassword);

  const [values, setValues] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [tokenInvalid, setTokenInvalid] = useState(!token);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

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

    const parsed = resetPasswordClientSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(mapZodErrors(parsed.error));
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await resetPassword({
        token,
        password: parsed.data.password,
      });
      setSucceeded(true);
    } catch (err) {
      if (err.code === 'INVALID_OR_EXPIRED_TOKEN') {
        setTokenInvalid(true);
        setFormError(err.message);
        return;
      }
      const apiFields = mapApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) {
        setErrors(apiFields);
      }
      setFormError(err.message || 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  if (tokenInvalid) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 sm:py-20">
        <div className="flex justify-center mb-6">
          <Logo variant="stacked" size="md" />
        </div>
        <Card variant="raised">
          <CardHeader>
            <div
              className="h-11 w-11 rounded-lg bg-danger-subtle text-danger-text flex items-center justify-center mb-2"
              aria-hidden="true"
            >
              <AlertCircle className="h-5 w-5" />
            </div>
            <CardTitle>Reset link invalid or expired</CardTitle>
            <CardDescription>
              {formError ||
                'This password reset link is invalid or has already expired.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="pb-6">
            <Link to="/forgot-password" className="block">
              <Button variant="primary" className="w-full">
                Request a new reset link
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (succeeded) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 sm:py-20">
        <div className="flex justify-center mb-6">
          <Logo variant="stacked" size="md" />
        </div>
        <Card variant="raised">
          <CardHeader>
            <div
              className="h-11 w-11 rounded-lg bg-success-subtle text-success-foreground flex items-center justify-center mb-2"
              aria-hidden="true"
            >
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <CardTitle>Password updated</CardTitle>
            <CardDescription>
              Your password has been changed and all previous sessions have been signed out.
            </CardDescription>
          </CardHeader>
          <CardContent className="pb-6">
            <Link to="/login" className="block">
              <Button variant="primary" className="w-full">
                Log in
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
          <CardTitle>Choose a new password</CardTitle>
          <CardDescription>
            Enter a new password for your SkillSync account.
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

            <div className="flex flex-col gap-1.5">
              <Input
                label="New password"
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
              <PasswordRuleHints password={values.password} />
            </div>

            <Input
              label="Confirm new password"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={values.confirmPassword}
              onChange={handleChange('confirmPassword')}
              error={errors.confirmPassword}
              disabled={submitting}
              required
            />

            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              className="w-full mt-2"
            >
              Reset password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
