import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  LogOut,
  Shield,
} from 'lucide-react';
import {
  AvatarUploader,
  AvailabilityGrid,
  NotificationPreferencesPanel,
  SkillEditor,
  TagInput,
} from '../components/profile';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  SkeletonText,
  Switch,
  Tabs,
  Textarea,
} from '../components/ui';
import {
  changePasswordClientSchema,
  mapApiValidationErrors,
  mapZodPathErrors,
  mentorFormSchema,
  profileEditorSchema,
} from '../features/profile/profileSchemas';
import { useAuthStore } from '../store/authStore';
import { useProfileStore } from '../store/profileStore';
import { useResumeStore } from '../store/resumeStore';
import { useToastStore } from '../store/toastStore';

const FALLBACK_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Africa/Cairo',
  'Africa/Lagos',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
];

const VALID_TABS = new Set([
  'profile',
  'skills',
  'availability',
  'mentoring',
  'notifications',
  'account',
]);

function getTimezoneOptions() {
  try {
    if (typeof Intl.supportedValuesOf === 'function') {
      const supported = Intl.supportedValuesOf('timeZone');
      if (Array.isArray(supported) && supported.length > 0) {
        return supported;
      }
    }
  } catch {
    // Use fallback timezone list when Intl.supportedValuesOf is unavailable
  }
  return FALLBACK_TIMEZONES;
}

function buildDraftFromServer(user, profile) {
  return {
    name: user?.name || '',
    headline: profile?.headline || '',
    bio: profile?.bio || '',
    location: profile?.location || '',
    timezone: profile?.timezone || '',
    education: {
      institution: profile?.education?.institution || '',
      fieldOfStudy: profile?.education?.fieldOfStudy || '',
      graduationYear:
        profile?.education?.graduationYear !== null &&
        profile?.education?.graduationYear !== undefined
          ? String(profile.education.graduationYear)
          : '',
    },
    skills: Array.isArray(profile?.skills)
      ? profile.skills.map((s) => ({
          name: s.name,
          key: s.key,
          level: s.level,
          verified: Boolean(s.verified),
          verifiedAt: s.verifiedAt || null,
        }))
      : [],
    interests: Array.isArray(profile?.interests) ? [...profile.interests] : [],
    learningGoals: Array.isArray(profile?.learningGoals)
      ? [...profile.learningGoals]
      : [],
    availability: Array.isArray(profile?.availability)
      ? profile.availability.map((a) => ({ day: a.day, slot: a.slot }))
      : [],
    links: {
      github: profile?.links?.github || '',
      linkedin: profile?.links?.linkedin || '',
      portfolio: profile?.links?.portfolio || '',
    },
    isDiscoverable:
      typeof profile?.isDiscoverable === 'boolean'
        ? profile.isDiscoverable
        : true,
    mentor: {
      expertise: Array.isArray(profile?.mentor?.expertise)
        ? [...profile.mentor.expertise]
        : [],
      yearsOfExperience:
        profile?.mentor?.yearsOfExperience !== null &&
        profile?.mentor?.yearsOfExperience !== undefined
          ? String(profile.mentor.yearsOfExperience)
          : '',
      statement: profile?.mentor?.statement || '',
      acceptingMentees:
        typeof profile?.mentor?.acceptingMentees === 'boolean'
          ? profile.mentor.acceptingMentees
          : true,
    },
  };
}

function serializeComparable(draft, role) {
  return JSON.stringify({
    name: draft.name,
    headline: draft.headline,
    bio: draft.bio,
    location: draft.location,
    timezone: draft.timezone,
    education: draft.education,
    skills: draft.skills.map((s) => ({ name: s.name, level: s.level })),
    interests: draft.interests,
    learningGoals: draft.learningGoals,
    availability: [...draft.availability]
      .map((a) => `${a.day}:${a.slot}`)
      .sort(),
    links: draft.links,
    isDiscoverable: draft.isDiscoverable,
    mentor: role === 'mentor' ? draft.mentor : null,
  });
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab = VALID_TABS.has(tabParam) ? tabParam : 'profile';

  const user = useAuthStore((s) => s.user);
  const changePassword = useAuthStore((s) => s.changePassword);
  const logoutAll = useAuthStore((s) => s.logoutAll);

  const profile = useProfileStore((s) => s.profile);
  const status = useProfileStore((s) => s.status);
  const error = useProfileStore((s) => s.error);
  const saving = useProfileStore((s) => s.saving);
  const switchingRole = useProfileStore((s) => s.switchingRole);
  const uploadingAvatar = useProfileStore((s) => s.uploadingAvatar);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);
  const saveProfile = useProfileStore((s) => s.saveProfile);
  const switchRole = useProfileStore((s) => s.switchRole);
  const uploadAvatar = useProfileStore((s) => s.uploadAvatar);
  const removeAvatar = useProfileStore((s) => s.removeAvatar);
  const primarySummary = useResumeStore((s) => s.primarySummary);
  const fetchPrimarySummary = useResumeStore((s) => s.fetchPrimarySummary);

  const addToast = useToastStore((s) => s.addToast);

  const [draftEdits, setDraftEdits] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formBannerError, setFormBannerError] = useState('');

  // Separate onboarding form for learners becoming mentors
  const [mentorDraftEdits, setMentorDraftEdits] = useState(null);
  const [mentorErrors, setMentorErrors] = useState({});
  const [mentorFormError, setMentorFormError] = useState('');

  // Confirmations
  const [downgradeModalOpen, setDowngradeModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [logoutAllModalOpen, setLogoutAllModalOpen] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // Password form state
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

  const timezones = useMemo(() => getTimezoneOptions(), []);

  useEffect(() => {
    fetchProfile().catch(() => {});
    fetchPrimarySummary().catch(() => {});
  }, [fetchProfile, fetchPrimarySummary]);

  const serverDraft = useMemo(() => {
    if (!profile || !user) return null;
    return buildDraftFromServer(user, profile);
  }, [profile, user]);

  const draft = draftEdits ?? serverDraft;
  const mentorDraft = mentorDraftEdits ?? (serverDraft?.mentor || {
    expertise: [],
    yearsOfExperience: '',
    statement: '',
    acceptingMentees: true,
  });

  const setDraft = (updater) => {
    setDraftEdits((prev) => {
      const base = prev ?? serverDraft;
      if (!base) return prev;
      return typeof updater === 'function' ? updater(base) : updater;
    });
  };

  const setMentorDraft = (updater) => {
    setMentorDraftEdits((prev) => {
      const base = prev ?? (serverDraft?.mentor || {
        expertise: [],
        yearsOfExperience: '',
        statement: '',
        acceptingMentees: true,
      });
      return typeof updater === 'function' ? updater(base) : updater;
    });
  };

  const baselineSerialized = useMemo(() => {
    if (!serverDraft || !user) return '';
    return serializeComparable(serverDraft, user.role);
  }, [serverDraft, user]);

  const draftSerialized = useMemo(() => {
    if (!draft || !user) return '';
    return serializeComparable(draft, user.role);
  }, [draft, user]);

  const dirty = Boolean(
    draft && baselineSerialized && draftSerialized !== baselineSerialized,
  );

  useEffect(() => {
    if (!dirty) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  const handleTabChange = (nextTab) => {
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const clearFieldError = (fieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[fieldKey]) return prev;
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
    if (formBannerError) setFormBannerError('');
  };

  const handleDiscard = () => {
    setDraftEdits(null);
    setFieldErrors({});
    setFormBannerError('');
  };

  const handleSaveProfile = async () => {
    if (!draft || !user) return;
    setFormBannerError('');
    setFieldErrors({});

    const parsedProfile = profileEditorSchema.safeParse({
      name: draft.name,
      headline: draft.headline,
      bio: draft.bio,
      location: draft.location,
      timezone: draft.timezone,
      education: draft.education,
      links: draft.links,
    });

    let mergedErrors = parsedProfile.success
      ? {}
      : mapZodPathErrors(parsedProfile.error);

    let parsedMentorData = null;
    if (user.role === 'mentor') {
      const parsedMentor = mentorFormSchema.safeParse(draft.mentor);
      if (!parsedMentor.success) {
        const rawMentorErrors = mapZodPathErrors(parsedMentor.error);
        for (const [k, v] of Object.entries(rawMentorErrors)) {
          mergedErrors[`mentor.${k}`] = v;
        }
      } else {
        parsedMentorData = parsedMentor.data;
      }
    }

    if (Object.keys(mergedErrors).length > 0) {
      setFieldErrors(mergedErrors);
      setFormBannerError('Please fix the highlighted fields before saving.');
      return;
    }

    const payload = {
      name: parsedProfile.data.name,
      headline: parsedProfile.data.headline,
      bio: parsedProfile.data.bio,
      location: parsedProfile.data.location,
      timezone: parsedProfile.data.timezone,
      education: parsedProfile.data.education,
      skills: draft.skills.map((s) => ({ name: s.name, level: s.level })),
      interests: draft.interests,
      learningGoals: draft.learningGoals,
      availability: draft.availability,
      links: parsedProfile.data.links,
      isDiscoverable: draft.isDiscoverable,
      ...(user.role === 'mentor' && parsedMentorData
        ? { mentor: parsedMentorData }
        : {}),
    };

    try {
      await saveProfile(payload);
      setDraftEdits(null);
      setMentorDraftEdits(null);
      addToast({
        variant: 'success',
        title: 'Profile updated',
        description: 'Your changes have been saved.',
      });
    } catch (err) {
      const apiFields = mapApiValidationErrors(err);
      if (Object.keys(apiFields).length > 0) {
        setFieldErrors(apiFields);
      }
      setFormBannerError(err.message || 'Could not save profile changes.');
    }
  };

  const handleBecomeMentor = async (event) => {
    event.preventDefault();
    setMentorFormError('');
    setMentorErrors({});

    const parsed = mentorFormSchema.safeParse(mentorDraft);
    if (!parsed.success) {
      setMentorErrors(mapZodPathErrors(parsed.error));
      setMentorFormError('Complete all required mentor details below.');
      return;
    }

    try {
      const updated = await switchRole({
        role: 'mentor',
        mentor: parsed.data,
      });
      const synced = buildDraftFromServer(updated.user, updated.profile);
      setDraftEdits((prev) =>
        prev ? { ...prev, mentor: synced.mentor } : null,
      );
      setMentorDraftEdits(null);
      addToast({
        variant: 'success',
        title: 'Mentor mode enabled',
        description: 'Your public profile now highlights your mentoring details.',
      });
    } catch (err) {
      const apiFields = mapApiValidationErrors(err);
      const stripped = {};
      for (const [k, v] of Object.entries(apiFields)) {
        stripped[k.replace(/^mentor\./, '')] = v;
      }
      if (Object.keys(stripped).length > 0) {
        setMentorErrors(stripped);
      }
      setMentorFormError(err.message || 'Could not enable mentor role.');
    }
  };

  const handleSwitchToLearner = async () => {
    try {
      await switchRole({ role: 'learner' });
      setMentorDraftEdits(null);
      setDowngradeModalOpen(false);
      addToast({
        variant: 'success',
        title: 'Switched to learner role',
        description:
          'Your mentor details are saved privately if you switch back later.',
      });
    } catch (err) {
      setDowngradeModalOpen(false);
      addToast({
        variant: 'error',
        title: 'Role change failed',
        description: err.message || 'Please try again.',
      });
    }
  };

  const handleAvatarUpload = async (file) => {
    const updated = await uploadAvatar(file);
    addToast({
      variant: 'success',
      title: 'Photo updated',
      description: 'Your profile photo is now live.',
    });
    return updated;
  };

  const handleAvatarRemove = async () => {
    const updated = await removeAvatar();
    addToast({
      variant: 'info',
      title: 'Photo removed',
      description: 'Your profile now displays your initials.',
    });
    return updated;
  };

  const handleDetectTimezone = () => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) {
        setDraft((prev) => ({ ...prev, timezone: detected }));
        clearFieldError('timezone');
      }
    } catch {
      // Ignore detection failure
    }
  };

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

  const handleViewPublicProfile = (event) => {
    if (dirty) {
      event.preventDefault();
      setLeaveModalOpen(true);
    }
  };

  if (status === 'loading' && !draft) {
    return (
      <div className="mx-auto max-w-4xl flex flex-col gap-6">
        <Skeleton className="h-12 w-64" />
        <Card>
          <CardContent className="py-8 flex flex-col gap-6">
            <Skeleton className="h-16 w-16 rounded-full" />
            <SkeletonText lines={5} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (status === 'error' && !draft) {
    return (
      <div className="mx-auto max-w-4xl">
        <ErrorState
          title="Unable to load your profile"
          description={error || 'Please try again.'}
          onRetry={() => fetchProfile().catch(() => {})}
        />
      </div>
    );
  }

  if (!draft || !user) {
    return null;
  }

  const timezoneOptions =
    draft.timezone && !timezones.includes(draft.timezone)
      ? [draft.timezone, ...timezones]
      : timezones;

  const publicProfilePath = `/u/${user.id}`;

  const tabItems = [
    {
      value: 'profile',
      label: 'Profile',
      content: (
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Photo & basic details</CardTitle>
              <CardDescription>
                Control how your name, headline, and location appear on your public profile.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6 pb-6">
              <AvatarUploader
                name={draft.name || user.name}
                avatarUrl={profile?.avatar?.url || ''}
                uploading={uploadingAvatar}
                onUpload={handleAvatarUpload}
                onRemove={handleAvatarRemove}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Full name"
                  value={draft.name}
                  maxLength={60}
                  error={fieldErrors.name}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, name: e.target.value }));
                    clearFieldError('name');
                  }}
                />
                <Input
                  label="Headline"
                  placeholder="e.g. Frontend engineer exploring distributed systems"
                  value={draft.headline}
                  maxLength={100}
                  error={fieldErrors.headline}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, headline: e.target.value }));
                    clearFieldError('headline');
                  }}
                />
              </div>

              <Textarea
                label="Bio"
                placeholder="Share your background, current projects, and what you enjoy collaborating on..."
                value={draft.bio}
                maxLength={600}
                rows={4}
                hint={`${draft.bio.length}/600 characters`}
                error={fieldErrors.bio}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, bio: e.target.value }));
                  clearFieldError('bio');
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <Input
                  label="Location"
                  placeholder="e.g. Toronto, Canada"
                  value={draft.location}
                  maxLength={80}
                  error={fieldErrors.location}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, location: e.target.value }));
                    clearFieldError('location');
                  }}
                />
                <div className="flex flex-col gap-2">
                  <Select
                    label="Timezone"
                    value={draft.timezone}
                    error={fieldErrors.timezone}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, timezone: e.target.value }));
                      clearFieldError('timezone');
                    }}
                  >
                    <option value="">Select a timezone</option>
                    {timezoneOptions.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </Select>
                  <button
                    type="button"
                    onClick={handleDetectTimezone}
                    className="self-start text-xs text-accent-text hover:underline cursor-pointer"
                  >
                    Use my browser timezone
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Education</CardTitle>
              <CardDescription>
                Optional academic or bootcamp background.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-6">
              <Input
                label="Institution"
                placeholder="University or program"
                value={draft.education.institution}
                maxLength={120}
                error={fieldErrors['education.institution']}
                onChange={(e) => {
                  setDraft((prev) => ({
                    ...prev,
                    education: { ...prev.education, institution: e.target.value },
                  }));
                  clearFieldError('education.institution');
                }}
              />
              <Input
                label="Field of study"
                placeholder="e.g. Computer Science"
                value={draft.education.fieldOfStudy}
                maxLength={120}
                error={fieldErrors['education.fieldOfStudy']}
                onChange={(e) => {
                  setDraft((prev) => ({
                    ...prev,
                    education: { ...prev.education, fieldOfStudy: e.target.value },
                  }));
                  clearFieldError('education.fieldOfStudy');
                }}
              />
              <Input
                label="Graduation year"
                type="number"
                min={1980}
                max={2100}
                placeholder="e.g. 2026"
                value={draft.education.graduationYear}
                error={fieldErrors['education.graduationYear']}
                onChange={(e) => {
                  setDraft((prev) => ({
                    ...prev,
                    education: { ...prev.education, graduationYear: e.target.value },
                  }));
                  clearFieldError('education.graduationYear');
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Links & visibility</CardTitle>
              <CardDescription>
                Only HTTPS links are accepted. Toggle discoverability to control whether other members can open your public profile.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5 pb-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  label="GitHub"
                  type="url"
                  placeholder="https://github.com/username"
                  value={draft.links.github}
                  error={fieldErrors['links.github']}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      links: { ...prev.links, github: e.target.value },
                    }));
                    clearFieldError('links.github');
                  }}
                />
                <Input
                  label="LinkedIn"
                  type="url"
                  placeholder="https://linkedin.com/in/username"
                  value={draft.links.linkedin}
                  error={fieldErrors['links.linkedin']}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      links: { ...prev.links, linkedin: e.target.value },
                    }));
                    clearFieldError('links.linkedin');
                  }}
                />
                <Input
                  label="Portfolio or website"
                  type="url"
                  placeholder="https://yoursite.com"
                  value={draft.links.portfolio}
                  error={fieldErrors['links.portfolio']}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      links: { ...prev.links, portfolio: e.target.value },
                    }));
                    clearFieldError('links.portfolio');
                  }}
                />
              </div>

              <div className="pt-2 border-t border-border-subtle">
                <Switch
                  checked={draft.isDiscoverable}
                  onCheckedChange={(checked) =>
                    setDraft((prev) => ({ ...prev, isDiscoverable: checked }))
                  }
                  label="Discoverable profile"
                  description="Allow verified members to view your public profile and include you in future matching."
                />
              </div>
            </CardContent>
          </Card>
        </div>
      ),
    },
    {
      value: 'skills',
      label: 'Skills & goals',
      content: (
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle>Technical & professional skills</CardTitle>
                  <CardDescription>
                    Add up to 25 skills and choose your self-assessed level. Verified badges come exclusively from skill assessments.
                  </CardDescription>
                </div>
                {primarySummary?.hasResume &&
                  primarySummary?.analyzedAt &&
                  primarySummary?.resumeId && (
                    <Link
                      to={`/resume/${primarySummary.resumeId}`}
                      className="text-xs font-medium text-accent-text hover:underline shrink-0"
                    >
                      Import skills from your resume
                    </Link>
                  )}
              </div>
            </CardHeader>
            <CardContent className="pb-6">
              <SkillEditor
                value={draft.skills}
                error={fieldErrors.skills}
                onChange={(nextSkills) => {
                  setDraft((prev) => ({ ...prev, skills: nextSkills }));
                  clearFieldError('skills');
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Interests & learning goals</CardTitle>
              <CardDescription>
                Share topics you want to explore and concrete outcomes you are working toward.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6 pb-6">
              <TagInput
                label="Interests"
                placeholder="e.g. Open Source, System Design"
                value={draft.interests}
                maxItems={15}
                maxLength={40}
                error={fieldErrors.interests}
                hint="Press Enter or comma to add up to 15 interests."
                onChange={(nextInterests) => {
                  setDraft((prev) => ({ ...prev, interests: nextInterests }));
                  clearFieldError('interests');
                }}
              />

              <TagInput
                label="Learning goals"
                placeholder="e.g. Build and deploy a production GraphQL API"
                value={draft.learningGoals}
                maxItems={10}
                maxLength={100}
                error={fieldErrors.learningGoals}
                hint="Add up to 10 focused goals (max 100 characters each)."
                onChange={(nextGoals) => {
                  setDraft((prev) => ({ ...prev, learningGoals: nextGoals }));
                  clearFieldError('learningGoals');
                }}
              />
            </CardContent>
          </Card>
        </div>
      ),
    },
    {
      value: 'availability',
      label: 'Availability',
      content: (
        <Card>
          <CardHeader>
            <CardTitle>Weekly study & mentoring windows</CardTitle>
            <CardDescription>
              {draft.timezone
                ? `Times correspond to your configured timezone (${draft.timezone}).`
                : 'Set your timezone in the Profile tab so peers know your local schedule.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="pb-6">
            <AvailabilityGrid
              value={draft.availability}
              onChange={(nextAvailability) => {
                setDraft((prev) => ({ ...prev, availability: nextAvailability }));
                clearFieldError('availability');
              }}
            />
          </CardContent>
        </Card>
      ),
    },
    {
      value: 'mentoring',
      label: 'Mentoring',
      content:
        user.role === 'admin' ? (
          <Card>
            <CardHeader>
              <CardTitle>Mentoring settings</CardTitle>
              <CardDescription>
                Administrator accounts stay on the admin role and do not switch between learner and mentor personas.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : user.role === 'mentor' ? (
          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>Mentor profile</CardTitle>
                    <CardDescription>
                      Your mentoring expertise and statement are visible on your public profile.
                    </CardDescription>
                  </div>
                  <Badge variant="accent">Active Mentor</Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-5 pb-6">
                <TagInput
                  label="Areas of expertise"
                  placeholder="e.g. Backend Architecture, React Performance"
                  value={draft.mentor.expertise}
                  maxItems={10}
                  maxLength={40}
                  error={fieldErrors['mentor.expertise']}
                  hint="List at least 1 area (up to 10)."
                  onChange={(nextExpertise) => {
                    setDraft((prev) => ({
                      ...prev,
                      mentor: { ...prev.mentor, expertise: nextExpertise },
                    }));
                    clearFieldError('mentor.expertise');
                  }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <Input
                    label="Years of experience"
                    type="number"
                    min={0}
                    max={50}
                    value={draft.mentor.yearsOfExperience}
                    error={fieldErrors['mentor.yearsOfExperience']}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        mentor: {
                          ...prev.mentor,
                          yearsOfExperience: e.target.value,
                        },
                      }));
                      clearFieldError('mentor.yearsOfExperience');
                    }}
                  />
                  <div className="pt-2 sm:pt-5">
                    <Switch
                      checked={draft.mentor.acceptingMentees}
                      onCheckedChange={(checked) =>
                        setDraft((prev) => ({
                          ...prev,
                          mentor: { ...prev.mentor, acceptingMentees: checked },
                        }))
                      }
                      label="Accepting new mentees"
                      description="Indicate whether you currently have capacity."
                    />
                  </div>
                </div>

                <Textarea
                  label="Mentoring statement"
                  placeholder="Describe who you help best, how you like to run sessions, and what mentees can expect..."
                  value={draft.mentor.statement}
                  maxLength={500}
                  rows={4}
                  hint={`${draft.mentor.statement.length}/500 characters (minimum 30)`}
                  error={fieldErrors['mentor.statement']}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      mentor: { ...prev.mentor, statement: e.target.value },
                    }));
                    clearFieldError('mentor.statement');
                  }}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Switch back to learner</CardTitle>
                <CardDescription>
                  Prefer to focus solely on learning right now? Switching back hides your mentor section publicly while keeping your mentoring details saved privately.
                </CardDescription>
              </CardHeader>
              <CardContent className="pb-6">
                <Button
                  type="button"
                  variant="secondary"
                  loading={switchingRole}
                  onClick={() => setDowngradeModalOpen(true)}
                >
                  Switch to learner role
                </Button>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Become a mentor</CardTitle>
              <CardDescription>
                Share your experience with peers on SkillSync. You can switch back to learner at any time without losing your mentor profile details.
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-6">
              <form
                onSubmit={handleBecomeMentor}
                noValidate
                className="flex flex-col gap-5"
              >
                {mentorFormError && (
                  <div
                    role="alert"
                    className="rounded-md bg-danger-subtle border border-danger/30 p-3.5 text-sm text-danger-text flex items-start gap-2.5"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{mentorFormError}</span>
                  </div>
                )}

                <TagInput
                  label="Areas of expertise"
                  placeholder="e.g. TypeScript, System Design, Career Transitions"
                  value={mentorDraft.expertise}
                  maxItems={10}
                  maxLength={40}
                  error={mentorErrors.expertise}
                  hint="Add at least 1 area of expertise (up to 10)."
                  onChange={(nextExpertise) => {
                    setMentorDraft((prev) => ({ ...prev, expertise: nextExpertise }));
                    setMentorErrors((prev) => ({ ...prev, expertise: undefined }));
                  }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <Input
                    label="Years of experience"
                    type="number"
                    min={0}
                    max={50}
                    placeholder="e.g. 5"
                    value={mentorDraft.yearsOfExperience}
                    error={mentorErrors.yearsOfExperience}
                    onChange={(e) => {
                      setMentorDraft((prev) => ({
                        ...prev,
                        yearsOfExperience: e.target.value,
                      }));
                      setMentorErrors((prev) => ({
                        ...prev,
                        yearsOfExperience: undefined,
                      }));
                    }}
                  />

                  <div className="pt-2 sm:pt-5">
                    <Switch
                      checked={mentorDraft.acceptingMentees}
                      onCheckedChange={(checked) =>
                        setMentorDraft((prev) => ({
                          ...prev,
                          acceptingMentees: checked,
                        }))
                      }
                      label="Accepting mentees immediately"
                      description="Display open capacity on your mentor profile."
                    />
                  </div>
                </div>

                <Textarea
                  label="Mentoring statement"
                  placeholder="Tell learners how you can help them grow (minimum 30 characters)..."
                  value={mentorDraft.statement}
                  maxLength={500}
                  rows={4}
                  hint={`${mentorDraft.statement.length}/500 characters (minimum 30)`}
                  error={mentorErrors.statement}
                  onChange={(e) => {
                    setMentorDraft((prev) => ({ ...prev, statement: e.target.value }));
                    setMentorErrors((prev) => ({
                      ...prev,
                      statement: undefined,
                    }));
                  }}
                />

                <div className="pt-1">
                  <Button type="submit" variant="primary" loading={switchingRole}>
                    Become a mentor
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ),
    },
    {
      value: 'account',
      label: 'Account',
      content: (
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Matching visibility</CardTitle>
              <CardDescription>
                Control whether your profile is discoverable in peer and mentor recommendations.
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-6">
              <Switch
                checked={draft.isDiscoverable}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({ ...prev, isDiscoverable: checked }))
                }
                label="Appear in matching"
                description="Allow verified members to discover your profile in peer and mentor matching."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <CardTitle>Change password</CardTitle>
              </div>
              <CardDescription>
                Updating your password signs out all other active sessions and sends a security notice to {user.email}.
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
                    setPwErrors((prev) => ({
                      ...prev,
                      currentPassword: undefined,
                    }));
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
                        showPasswords.next
                          ? 'Hide new password'
                          : 'Show new password'
                      }
                      onClick={() =>
                        setShowPasswords((prev) => ({
                          ...prev,
                          next: !prev.next,
                        }))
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
                    setPwErrors((prev) => ({
                      ...prev,
                      confirmPassword: undefined,
                    }));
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
        </div>
      ),
    },
    {
      value: 'notifications',
      label: 'Notifications',
      content: <NotificationPreferencesPanel />,
    },
  ];

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-6 pb-20">
      <PageHeader
        eyebrow="Workspace"
        title="Profile & Settings"
        description="Manage your public profile, skills, availability, mentoring role, and account security."
        action={
          <Link to={publicProfilePath} onClick={handleViewPublicProfile}>
            <Button type="button" variant="secondary" size="sm">
              <span>View public profile</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      {formBannerError && (
        <div
          role="alert"
          className="rounded-md bg-danger-subtle border border-danger/30 p-3.5 text-sm text-danger-text flex items-start gap-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{formBannerError}</span>
        </div>
      )}

      <Tabs
        items={tabItems}
        value={activeTab}
        onChange={handleTabChange}
      />

      {dirty && (
        <div
          role="region"
          aria-label="Unsaved changes bar"
          className="sticky bottom-4 z-20 rounded-lg bg-surface-raised border border-border shadow-md px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm font-medium text-foreground">
            You have unsaved profile changes
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={handleDiscard}
            >
              Discard
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={saving}
              onClick={handleSaveProfile}
            >
              Save changes
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={downgradeModalOpen}
        onClose={() => setDowngradeModalOpen(false)}
        title="Switch back to learner?"
        description="Your mentor expertise and statement will be preserved privately in case you re-enable mentoring later."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDowngradeModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={switchingRole}
              onClick={handleSwitchToLearner}
            >
              Switch to learner
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted leading-relaxed">
          Your public profile will display your learner badge and hide the mentoring section until you opt back in.
        </p>
      </Modal>

      <Modal
        open={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
        title="Discard unsaved changes?"
        description="You have unsaved changes on your profile."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setLeaveModalOpen(false)}
            >
              Keep editing
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                setLeaveModalOpen(false);
                navigate(publicProfilePath);
              }}
            >
              Discard & view profile
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted leading-relaxed">
          Opening your public profile now will discard edits that have not been saved.
        </p>
      </Modal>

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
