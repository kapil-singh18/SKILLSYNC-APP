import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  Moon,
  Shield,
  Sun,
} from 'lucide-react';
import { NotificationPreferencesPanel } from '../components/profile';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  PageHeader,
  Switch,
} from '../components/ui';
import {
  changePasswordClientSchema,
  mapApiValidationErrors,
  mapZodPathErrors,
} from '../features/profile/profileSchemas';
import { useAuthStore } from '../store/authStore';
import { useProfileStore } from '../store/profileStore';
import { useToastStore } from '../store/toastStore';
import { useUiStore } from '../store/uiStore';

const SECTIONS = [
  { id: 'account', label: 'Account' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'privacy', label: 'Privacy and matching' },
];

const VALID_SECTION_IDS = new Set(SECTIONS.map((s) => s.id));

function AccountSection() {
  const user = useAuthStore((s) => s.user);
  const changePassword = useAuthStore((s) => s.changePassword);
  const logoutAll = useAuthStore((s) => s.logoutAll);
  const addToast = useToastStore((s) => s.addToast);
  const navigate = useNavigate();

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwErrors, setPwErrors] = useState({});
  const [pwFormError, setPwFormError] = useState('');
  const [changingPw, setChangingPw] = useState(false);
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [logoutAllModalOpen, setLogoutAllModalOpen] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setPwFormError('');
    setPwErrors({});

    const parsed = changePasswordClientSchema.safeParse(pwForm);
    if (!parsed.success) {
      setPwErrors(mapZodPathErrors(parsed.error));
      return;
    }

    setChangingPw(true);
    try {
      await changePassword({
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      addToast({
        variant: 'success',
        title: 'Password updated',
        description: 'All other active sessions were signed out.',
      });
    } catch (err) {
      const apiFields = mapApiValidationErrors(err);
      if (Object.keys(apiFields).length > 0) {
        setPwErrors(apiFields);
      }
      setPwFormError(err.message || 'Could not change password.');
    } finally {
      setChangingPw(false);
    }
  };

  const handleLogoutAll = async () => {
    setLoggingOutAll(true);
    try {
      await logoutAll();
      setLogoutAllModalOpen(false);
      addToast({
        variant: 'info',
        title: 'Signed out everywhere',
        description: 'All active sessions have been revoked.',
      });
      navigate('/login', { replace: true });
    } finally {
      setLoggingOutAll(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Email address</CardTitle>
          <CardDescription>
            Your primary sign-in address and verification status.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-6 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium text-foreground">{user?.email}</span>
          {user?.emailVerified && (
            <Badge variant="success" className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verified</span>
            </Badge>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-accent-text" aria-hidden="true" />
            <CardTitle>Change password</CardTitle>
          </div>
          <CardDescription>
            Updating your password signs out all other active sessions and sends a security notice to {user?.email}.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-6">
          <form
            onSubmit={handleChangePassword}
            noValidate
            className="flex flex-col gap-4 max-w-md"
          >
            {pwFormError && (
              <div
                role="alert"
                className="rounded-md bg-danger-subtle border border-danger/30 p-3.5 text-sm text-danger-text flex items-start gap-2.5"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{pwFormError}</span>
              </div>
            )}

            <Input
              label="Current password"
              type={showPasswords.current ? 'text' : 'password'}
              autoComplete="current-password"
              value={pwForm.currentPassword}
              error={pwErrors.currentPassword}
              disabled={changingPw}
              onChange={(e) => {
                setPwForm((prev) => ({
                  ...prev,
                  currentPassword: e.target.value,
                }));
                setPwErrors((prev) => ({ ...prev, currentPassword: undefined }));
              }}
              rightElement={
                <button
                  type="button"
                  aria-label={
                    showPasswords.current
                      ? 'Hide current password'
                      : 'Show current password'
                  }
                  onClick={() =>
                    setShowPasswords((prev) => ({
                      ...prev,
                      current: !prev.current,
                    }))
                  }
                  className="inline-flex items-center justify-center h-8 w-8 rounded-sm text-muted hover:text-foreground cursor-pointer"
                >
                  {showPasswords.current ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              }
            />

            <Input
              label="New password"
              type={showPasswords.next ? 'text' : 'password'}
              autoComplete="new-password"
              hint="At least 8 characters, including a letter and a number."
              value={pwForm.newPassword}
              error={pwErrors.newPassword}
              disabled={changingPw}
              onChange={(e) => {
                setPwForm((prev) => ({ ...prev, newPassword: e.target.value }));
                setPwErrors((prev) => ({ ...prev, newPassword: undefined }));
              }}
              rightElement={
                <button
                  type="button"
                  aria-label={
                    showPasswords.next ? 'Hide new password' : 'Show new password'
                  }
                  onClick={() =>
                    setShowPasswords((prev) => ({ ...prev, next: !prev.next }))
                  }
                  className="inline-flex items-center justify-center h-8 w-8 rounded-sm text-muted hover:text-foreground cursor-pointer"
                >
                  {showPasswords.next ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              }
            />

            <Input
              label="Confirm new password"
              type={showPasswords.confirm ? 'text' : 'password'}
              autoComplete="new-password"
              value={pwForm.confirmPassword}
              error={pwErrors.confirmPassword}
              disabled={changingPw}
              onChange={(e) => {
                setPwForm((prev) => ({
                  ...prev,
                  confirmPassword: e.target.value,
                }));
                setPwErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }}
              rightElement={
                <button
                  type="button"
                  aria-label={
                    showPasswords.confirm
                      ? 'Hide confirm password'
                      : 'Show confirm password'
                  }
                  onClick={() =>
                    setShowPasswords((prev) => ({
                      ...prev,
                      confirm: !prev.confirm,
                    }))
                  }
                  className="inline-flex items-center justify-center h-8 w-8 rounded-sm text-muted hover:text-foreground cursor-pointer"
                >
                  {showPasswords.confirm ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              }
            />

            <div className="pt-1">
              <Button type="submit" variant="primary" loading={changingPw}>
                Update password
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Active sessions</CardTitle>
          <CardDescription>
            Revoke all signed-in browsers and devices immediately. You will need to sign in again.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-6">
          <Button
            type="button"
            variant="danger"
            onClick={() => setLogoutAllModalOpen(true)}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out everywhere</span>
          </Button>
        </CardContent>
      </Card>

      <Modal
        open={logoutAllModalOpen}
        onClose={() => setLogoutAllModalOpen(false)}
        title="Sign out of all devices?"
        description="This immediately invalidates your current session token and all other active sessions."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setLogoutAllModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={loggingOutAll}
              onClick={handleLogoutAll}
            >
              Sign out everywhere
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted leading-relaxed">
          You will be redirected to the login page and will need to sign in again.
        </p>
      </Modal>
    </div>
  );
}

function AppearanceSection() {
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);

  const options = [
    {
      id: 'dark',
      title: 'Dark theme',
      description: 'Low-glare charcoal surface designed for focused evening sessions.',
      icon: Moon,
    },
    {
      id: 'light',
      title: 'Light theme',
      description: 'Crisp bright surface for daylight workspaces.',
      icon: Sun,
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Choose the interface theme applied across SkillSync on this device.
        </CardDescription>
      </CardHeader>
      <CardContent className="pb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {options.map((opt) => {
          const Icon = opt.icon;
          const active = theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => setTheme(opt.id)}
              className={`text-left rounded-lg border p-4 transition-colors duration-150 cursor-pointer flex flex-col gap-3 ${
                active
                  ? 'border-accent bg-accent-subtle/40'
                  : 'border-border bg-surface hover:bg-surface-raised'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="h-9 w-9 rounded-md border border-border bg-surface-raised flex items-center justify-center text-foreground">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                {active && <Badge variant="accent">Active</Badge>}
              </div>
              <div>
                <div className="text-sm font-semibold text-foreground">
                  {opt.title}
                </div>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  {opt.description}
                </p>
              </div>
            </button>
          );
        })}
      </CardContent>
    </Card>
  );
}

function PrivacySection() {
  const profile = useProfileStore((s) => s.profile);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);
  const saveProfile = useProfileStore((s) => s.saveProfile);
  const addToast = useToastStore((s) => s.addToast);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) {
      fetchProfile().catch(() => {});
    }
  }, [profile, fetchProfile]);

  const isDiscoverable =
    typeof profile?.isDiscoverable === 'boolean' ? profile.isDiscoverable : true;

  const handleToggle = async (checked) => {
    setSaving(true);
    try {
      await saveProfile({ isDiscoverable: checked });
      addToast({
        variant: 'success',
        title: checked ? 'Profile visible in matching' : 'Profile hidden from matching',
        description: checked
          ? 'Verified members can now discover your profile.'
          : 'Your profile will no longer appear in peer or mentor recommendations.',
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not update visibility',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Matching visibility</CardTitle>
          <CardDescription>
            Control whether verified members can discover your profile in peer and mentor recommendations.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-6">
          <Switch
            checked={isDiscoverable}
            disabled={saving || !profile}
            onCheckedChange={handleToggle}
            label="Discoverable profile"
            description="When disabled, you remain visible to existing connections but are hidden from new discovery results."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Connections & blocked members</CardTitle>
          <CardDescription>
            Review your accepted connections or manage people you have blocked.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-6">
          <Link to="/network?tab=connections">
            <Button type="button" variant="secondary" size="sm">
              Manage connections
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  const { section } = useParams();

  if (section && !VALID_SECTION_IDS.has(section)) {
    return <Navigate to="/settings/account" replace />;
  }

  const activeSection = section || 'account';

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-6 pb-12">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Manage your account security, notification preferences, appearance, and matching privacy."
      />

      <nav
        aria-label="Settings sections"
        className="flex flex-wrap gap-1 border-b border-border-subtle pb-px"
      >
        {SECTIONS.map((item) => {
          const active = item.id === activeSection;
          return (
            <Link
              key={item.id}
              to={`/settings/${item.id}`}
              aria-current={active ? 'page' : undefined}
              className={`px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors duration-150 whitespace-nowrap ${
                active
                  ? 'border-accent text-accent-text'
                  : 'border-transparent text-muted hover:text-foreground'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {activeSection === 'account' && <AccountSection />}
      {activeSection === 'notifications' && <NotificationPreferencesPanel />}
      {activeSection === 'appearance' && <AppearanceSection />}
      {activeSection === 'privacy' && <PrivacySection />}
    </div>
  );
}
