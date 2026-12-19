import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  FolderKanban,
  Route,
  Users,
} from 'lucide-react';
import { AvailabilityGrid, SkillEditor, TagInput } from '../profile';
import {
  Button,
  Input,
  Modal,
  ProgressBar,
  Select,
  Textarea,
} from '../ui';
import { useAuthStore } from '../../store/authStore';
import { useProfileStore } from '../../store/profileStore';
import { useToastStore } from '../../store/toastStore';

const TOUR_SLIDES = [
  {
    id: 'connect',
    eyebrow: '1 of 4 · Connect',
    title: 'Find peers and mentors who match your goals',
    description:
      'SkillSync ranks peers and mentors by shared skills, learning goals, and timezone overlap—with clear explanations for every recommendation.',
    icon: Users,
  },
  {
    id: 'learn',
    eyebrow: '2 of 4 · Learn',
    title: 'Verify skills and follow phased roadmaps',
    description:
      'Take timed assessments to earn verified skill badges, then build a weekly roadmap tailored to your current level and schedule.',
    icon: Route,
  },
  {
    id: 'build',
    eyebrow: '3 of 4 · Build',
    title: 'Collaborate in study rooms and Kanban projects',
    description:
      'Move straight from real-time chat into structured project boards with tasks, priorities, assignees, and linked team rooms.',
    icon: FolderKanban,
  },
  {
    id: 'work',
    eyebrow: '4 of 4 · Work',
    title: 'Match with live jobs and mentor opportunities',
    description:
      'Analyze your resume privately, inspect job fit scores and skill gaps, apply to mentor-posted openings, and track every application in one pipeline.',
    icon: Briefcase,
  },
];

const FALLBACK_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

function getTimezones() {
  try {
    if (typeof Intl.supportedValuesOf === 'function') {
      const list = Intl.supportedValuesOf('timeZone');
      if (Array.isArray(list) && list.length > 0) return list;
    }
  } catch {
    // Fallback list
  }
  return FALLBACK_TIMEZONES;
}

function clampInitialStep(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(4, Math.floor(n));
}

function OnboardingModalContent({ onClose, onCompleted, tourOnly }) {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const completeness = useProfileStore((s) => s.completeness);
  const saveProfile = useProfileStore((s) => s.saveProfile);
  const updateOnboarding = useProfileStore((s) => s.updateOnboarding);
  const addToast = useToastStore((s) => s.addToast);

  const [step, setStep] = useState(() =>
    tourOnly ? 0 : clampInitialStep(user?.onboarding?.step ?? 0),
  );
  const [tourIndex, setTourIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  // Draft fields synced from existing profile
  const [headline, setHeadline] = useState(() => profile?.headline || '');
  const [bio, setBio] = useState(() => profile?.bio || '');
  const [location, setLocation] = useState(() => profile?.location || '');
  const [timezone, setTimezone] = useState(() => profile?.timezone || '');
  const [skills, setSkills] = useState(() =>
    Array.isArray(profile?.skills)
      ? profile.skills.map((s) => ({
          name: s.name,
          key: s.key,
          level: s.level,
          verified: Boolean(s.verified),
        }))
      : [],
  );
  const [interests, setInterests] = useState(() =>
    Array.isArray(profile?.interests) ? [...profile.interests] : [],
  );
  const [learningGoals, setLearningGoals] = useState(() =>
    Array.isArray(profile?.learningGoals) ? [...profile.learningGoals] : [],
  );
  const [availability, setAvailability] = useState(() =>
    Array.isArray(profile?.availability) ? [...profile.availability] : [],
  );

  const timezones = getTimezones();
  const timezoneOptions =
    timezone && !timezones.includes(timezone)
      ? [timezone, ...timezones]
      : timezones;

  const handleSkipOrClose = async () => {
    if (tourOnly) {
      onClose?.();
      return;
    }
    setSaving(true);
    try {
      await updateOnboarding({ status: 'skipped', step });
      onCompleted?.();
      onClose?.();
    } catch {
      onClose?.();
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async () => {
    if (tourOnly) {
      onClose?.();
      return;
    }
    setSaving(true);
    try {
      await updateOnboarding({ status: 'completed', step: 4 });
      addToast({
        variant: 'success',
        title: 'Welcome to SkillSync',
        description: 'Your workspace is ready. You can update your profile anytime.',
      });
      onCompleted?.();
      onClose?.();
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not complete onboarding',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const persistStepProgress = async (nextStep) => {
    if (tourOnly) return;
    try {
      await updateOnboarding({ step: nextStep });
    } catch {
      // Non-blocking progress save
    }
  };

  const handleNext = async () => {
    if (tourOnly) {
      if (tourIndex < TOUR_SLIDES.length - 1) {
        setTourIndex((i) => i + 1);
      } else {
        onClose?.();
      }
      return;
    }

    if (step === 0) {
      if (tourIndex < TOUR_SLIDES.length - 1) {
        setTourIndex((i) => i + 1);
        return;
      }
      setStep(1);
      await persistStepProgress(1);
      return;
    }

    setSaving(true);
    try {
      if (step === 1) {
        await saveProfile({ headline, bio, location, timezone });
        setStep(2);
        await persistStepProgress(2);
      } else if (step === 2) {
        await saveProfile({
          skills: skills.map((s) => ({ name: s.name, level: s.level })),
          interests,
          learningGoals,
        });
        setStep(3);
        await persistStepProgress(3);
      } else if (step === 3) {
        await saveProfile({ availability });
        setStep(4);
        await persistStepProgress(4);
      } else if (step === 4) {
        await handleFinish();
      }
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not save step',
        description: err?.message || 'Please check your entries and try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    if (tourOnly) {
      setTourIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (step === 0) {
      setTourIndex((i) => Math.max(0, i - 1));
    } else if (step === 1) {
      setStep(0);
      setTourIndex(TOUR_SLIDES.length - 1);
    } else {
      setStep((s) => Math.max(0, s - 1));
    }
  };

  const handleDetectTimezone = () => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) setTimezone(detected);
    } catch {
      // Ignore
    }
  };

  const activeSlide = TOUR_SLIDES[tourIndex] || TOUR_SLIDES[0];
  const SlideIcon = activeSlide.icon;
  const percentComplete = completeness?.percent ?? 0;

  const modalTitle = tourOnly
    ? 'Product tour'
    : [
        'Welcome to SkillSync',
        'About you',
        'Skills & interests',
        'Your availability',
        'You are ready to start',
      ][step];

  const modalDescription = tourOnly
    ? 'A quick look at the core areas of SkillSync.'
    : step === 0
      ? 'Step 1 of 5 · Quick workspace overview'
      : `Step ${step + 1} of 5`;

  return (
    <Modal
      open
      size="xl"
      onClose={handleSkipOrClose}
      title={modalTitle}
      description={modalDescription}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {!tourOnly && step < 4 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={handleSkipOrClose}
              >
                Skip for now
              </Button>
            )}
            {tourOnly && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClose}
              >
                Close
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {(step > 0 || tourIndex > 0) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={handleBack}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back</span>
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={saving}
              onClick={handleNext}
            >
              <span>
                {tourOnly
                  ? tourIndex === TOUR_SLIDES.length - 1
                    ? 'Done'
                    : 'Next'
                  : step === 4
                    ? 'Open dashboard'
                    : step === 0 && tourIndex < TOUR_SLIDES.length - 1
                      ? 'Next'
                      : 'Save & continue'}
              </span>
              {(!tourOnly && step < 4) ||
              (tourOnly && tourIndex < TOUR_SLIDES.length - 1) ? (
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              ) : null}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {!tourOnly && (
          <ProgressBar value={Math.round(((step + 1) / 5) * 100)} />
        )}

        {(tourOnly || step === 0) && (
          <div className="rounded-xl border border-border bg-surface p-6 flex flex-col items-center text-center gap-4">
            <span className="h-14 w-14 rounded-xl bg-accent-subtle text-accent-text flex items-center justify-center">
              <SlideIcon className="h-7 w-7" aria-hidden="true" />
            </span>
            <div className="text-xs font-medium uppercase tracking-wider text-accent-text">
              {activeSlide.eyebrow}
            </div>
            <h3 className="font-display text-xl font-semibold text-foreground max-w-md">
              {activeSlide.title}
            </h3>
            <p className="text-sm text-muted leading-relaxed max-w-lg">
              {activeSlide.description}
            </p>
            <div className="flex items-center gap-2 pt-2" role="tablist" aria-label="Tour slides">
              {TOUR_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === tourIndex}
                  aria-label={`Slide ${idx + 1}: ${s.id}`}
                  onClick={() => setTourIndex(idx)}
                  className={`h-2 rounded-full transition-all duration-150 cursor-pointer ${
                    idx === tourIndex ? 'w-6 bg-accent' : 'w-2 bg-border'
                  }`}
                />
              ))}
            </div>
          </div>
        )}

        {!tourOnly && step === 1 && (
          <div className="flex flex-col gap-4">
            <Input
              label="Headline"
              placeholder="e.g. Full-stack learner exploring distributed systems"
              value={headline}
              maxLength={100}
              onChange={(e) => setHeadline(e.target.value)}
            />
            <Textarea
              label="Short bio"
              placeholder="Share what you are learning or building..."
              value={bio}
              maxLength={600}
              rows={3}
              hint={`${bio.length}/600 characters`}
              onChange={(e) => setBio(e.target.value)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <Input
                label="Location"
                placeholder="e.g. Bengaluru, India"
                value={location}
                maxLength={80}
                onChange={(e) => setLocation(e.target.value)}
              />
              <div className="flex flex-col gap-1.5">
                <Select
                  label="Timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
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
          </div>
        )}

        {!tourOnly && step === 2 && (
          <div className="flex flex-col gap-5">
            <SkillEditor value={skills} onChange={setSkills} />
            <TagInput
              label="Interests"
              placeholder="e.g. Open Source, System Design"
              value={interests}
              maxItems={15}
              maxLength={40}
              onChange={setInterests}
            />
            <TagInput
              label="Learning goals"
              placeholder="e.g. Ship a full-stack TypeScript app"
              value={learningGoals}
              maxItems={10}
              maxLength={100}
              onChange={setLearningGoals}
            />
          </div>
        )}

        {!tourOnly && step === 3 && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              Select the weekly windows when you are usually available to collaborate or meet.
            </p>
            <AvailabilityGrid value={availability} onChange={setAvailability} />
          </div>
        )}

        {!tourOnly && step === 4 && (
          <div className="rounded-xl border border-border bg-surface p-6 flex flex-col items-center text-center gap-4">
            <span className="h-12 w-12 rounded-full bg-success-subtle text-success-foreground flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <h3 className="font-display text-lg font-semibold text-foreground">
              Profile completeness: {percentComplete}%
            </h3>
            <div className="w-full max-w-xs">
              <ProgressBar value={percentComplete} />
            </div>
            <p className="text-sm text-muted max-w-md leading-relaxed">
              Want to mentor others? You can switch to mentor mode anytime from{' '}
              <span className="text-foreground font-medium">Profile → Mentoring</span>.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}

export function OnboardingModal({
  open = false,
  tourOnly = false,
  onClose,
  onCompleted,
}) {
  if (!open) return null;
  return (
    <OnboardingModalContent
      key={tourOnly ? 'tour-only' : 'onboarding-flow'}
      tourOnly={tourOnly}
      onClose={onClose}
      onCompleted={onCompleted}
    />
  );
}
