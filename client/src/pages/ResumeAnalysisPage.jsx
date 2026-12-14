import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Download,
  Info,
  Plus,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ErrorState,
  PageHeader,
  Select,
  Skeleton,
  SkeletonText,
  Spinner,
  Tooltip,
} from '../components/ui';
import { useProfileStore } from '../store/profileStore';
import { useResumeStore } from '../store/resumeStore';
import { useToastStore } from '../store/toastStore';

const SKILL_LEVEL_OPTIONS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const CATEGORY_ORDER = ['technical', 'tool', 'soft', 'language'];
const CATEGORY_LABELS = {
  technical: 'Technical skills',
  tool: 'Tools & platforms',
  soft: 'Soft skills',
  language: 'Languages',
};

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
const PRIORITY_VARIANTS = {
  high: 'danger',
  medium: 'warning',
  low: 'neutral',
};

const SECTION_FILTER_OPTIONS = [
  { value: 'all', label: 'All sections' },
  { value: 'summary', label: 'Summary' },
  { value: 'experience', label: 'Experience' },
  { value: 'skills', label: 'Skills' },
  { value: 'education', label: 'Education' },
  { value: 'projects', label: 'Projects' },
  { value: 'formatting', label: 'Formatting' },
  { value: 'other', label: 'Other' },
];

const MAX_PROFILE_SKILLS = 25;

function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(dateStr));
  } catch {
    return '';
  }
}

function getAnalysisErrorCopy(err, failureCode) {
  const code = err?.code || failureCode || 'ANALYSIS_FAILED';
  switch (code) {
    case 'NOT_A_RESUME':
      return {
        title: 'Document does not look like a resume',
        description:
          err?.message ||
          'The uploaded file does not appear to be a resume or CV. Upload a resume document to run analysis.',
        canRetry: true,
      };
    case 'ANALYSIS_IN_PROGRESS':
      return {
        title: 'Analysis already running',
        description:
          'An analysis is currently running for this resume. Please wait a few seconds and retry.',
        canRetry: true,
      };
    case 'RATE_LIMIT_EXCEEDED':
      return {
        title: 'Daily re-analysis limit reached',
        description:
          err?.message ||
          'You can re-analyze each resume up to 5 times per day. Please try again tomorrow.',
        canRetry: false,
      };
    case 'SERVICE_NOT_CONFIGURED':
      return {
        title: 'AI analysis is not configured',
        description:
          err?.message ||
          'Resume analysis requires Gemini API configuration on the server.',
        canRetry: false,
      };
    case 'AI_UNAVAILABLE':
      return {
        title: 'AI analysis temporarily unavailable',
        description:
          err?.message ||
          'The AI analysis service could not complete right now. Please try again.',
        canRetry: true,
      };
    default:
      return {
        title: 'Analysis could not complete',
        description:
          err?.message || 'Something went wrong while analyzing this resume.',
        canRetry: true,
      };
  }
}

function triggerSignedDownload(url) {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function ResumeAnalysisPage() {
  const { id } = useParams();

  const activeResume = useResumeStore((s) => s.activeResume);
  const activeAnalysis = useResumeStore((s) => s.activeAnalysis);
  const detailStatus = useResumeStore((s) => s.detailStatus);
  const detailError = useResumeStore((s) => s.detailError);
  const analyzingIds = useResumeStore((s) => s.analyzingIds);
  const analyzeError = useResumeStore((s) => s.analyzeError);
  const importingSkills = useResumeStore((s) => s.importingSkills);

  const fetchOne = useResumeStore((s) => s.fetchOne);
  const analyze = useResumeStore((s) => s.analyze);
  const getDownloadUrl = useResumeStore((s) => s.getDownloadUrl);
  const importSkills = useResumeStore((s) => s.importSkills);

  const profile = useProfileStore((s) => s.profile);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  const addToast = useToastStore((s) => s.addToast);

  const [selectionOverridesByAnalysis, setSelectionOverridesByAnalysis] =
    useState({});
  const [levelOverridesByAnalysis, setLevelOverridesByAnalysis] = useState({});
  const [sectionFilter, setSectionFilter] = useState('all');
  const [importFeedback, setImportFeedback] = useState(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetchOne(id).catch(() => {});
    if (!profile) {
      fetchProfile().catch(() => {});
    }
  }, [id, fetchOne, fetchProfile, profile]);

  const profileSkillKeys = useMemo(() => {
    const list = Array.isArray(profile?.skills) ? profile.skills : [];
    return new Set(list.map((s) => s.key));
  }, [profile]);

  const profileSkillCount = Array.isArray(profile?.skills)
    ? profile.skills.length
    : 0;

  const analysisKey = activeAnalysis?.id || 'none';

  const currentSelectionOverrides = useMemo(
    () => selectionOverridesByAnalysis[analysisKey] || {},
    [selectionOverridesByAnalysis, analysisKey],
  );

  const currentLevelOverrides = useMemo(
    () => levelOverridesByAnalysis[analysisKey] || {},
    [levelOverridesByAnalysis, analysisKey],
  );

  const isAnalyzing =
    Boolean(analyzingIds[id]) || activeResume?.status === 'analyzing';

  const groupedSkills = useMemo(() => {
    const skills = activeAnalysis?.detectedSkills || [];
    const groups = new Map();
    for (const cat of CATEGORY_ORDER) {
      groups.set(cat, []);
    }
    for (const skill of skills) {
      const list = groups.get(skill.category) || [];
      list.push(skill);
      groups.set(skill.category, list);
    }
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      label: CATEGORY_LABELS[cat] || cat,
      items: groups.get(cat) || [],
    })).filter((g) => g.items.length > 0);
  }, [activeAnalysis]);

  const selectedKeys = useMemo(() => {
    const detected = activeAnalysis?.detectedSkills || [];
    return detected
      .filter((s) => {
        if (profileSkillKeys.has(s.key)) return false;
        if (
          Object.prototype.hasOwnProperty.call(currentSelectionOverrides, s.key)
        ) {
          return Boolean(currentSelectionOverrides[s.key]);
        }
        return true;
      })
      .map((s) => s.key);
  }, [activeAnalysis, profileSkillKeys, currentSelectionOverrides]);

  const sortedAndFilteredTips = useMemo(() => {
    const tips = [...(activeAnalysis?.improvementTips || [])];
    tips.sort(
      (a, b) =>
        (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9),
    );
    if (sectionFilter === 'all') return tips;
    return tips.filter((t) => t.section === sectionFilter);
  }, [activeAnalysis, sectionFilter]);

  const handleAnalyze = async () => {
    if (!id) return;
    setImportFeedback(null);
    try {
      await analyze(id);
      addToast({
        variant: 'success',
        title: 'Resume analysis complete',
      });
    } catch {
      // Handled by analyzeError banner
    }
  };

  const handleDownload = async () => {
    if (!id) return;
    setDownloading(true);
    try {
      const { url } = await getDownloadUrl(id);
      if (url) {
        triggerSignedDownload(url);
      }
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Download unavailable',
        description: err.message || 'Could not generate download link.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleImportSkills = async () => {
    if (!id || selectedKeys.length === 0) return;
    setImportFeedback(null);

    if (selectedKeys.length > 15) {
      setImportFeedback({
        variant: 'error',
        message: 'You can import up to 15 skills per request. Deselect a few skills and try again.',
      });
      return;
    }

    const levels = {};
    for (const key of selectedKeys) {
      levels[key] = currentLevelOverrides[key] || 'beginner';
    }

    try {
      const res = await importSkills(id, {
        keys: selectedKeys,
        levels,
      });

      const addedCount = res.added?.length ?? 0;
      const skippedCount = res.skipped?.length ?? 0;

      setSelectionOverridesByAnalysis((prev) => {
        const current = { ...(prev[analysisKey] || {}) };
        for (const key of selectedKeys) {
          current[key] = false;
        }
        return { ...prev, [analysisKey]: current };
      });

      if (addedCount > 0 && skippedCount > 0) {
        setImportFeedback({
          variant: 'success',
          message: `Added ${addedCount} skill${addedCount === 1 ? '' : 's'} to your profile (${skippedCount} already present).`,
        });
      } else if (addedCount > 0) {
        setImportFeedback({
          variant: 'success',
          message: `Added ${addedCount} skill${addedCount === 1 ? '' : 's'} to your profile.`,
        });
      } else {
        setImportFeedback({
          variant: 'info',
          message: 'All selected skills were already on your profile.',
        });
      }
    } catch (err) {
      setImportFeedback({
        variant: 'error',
        message:
          err.message ||
          'Could not import selected skills. Check your 25-skill profile limit.',
      });
    }
  };

  if (detailStatus === 'loading' && !activeResume) {
    return (
      <div className="mx-auto max-w-5xl flex flex-col gap-6 pb-12">
        <Skeleton className="h-10 w-64" />
        <Card>
          <CardContent className="py-6 flex flex-col gap-3">
            <Skeleton className="h-5 w-48" />
            <SkeletonText lines={4} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (detailStatus === 'error' && !activeResume) {
    return (
      <div className="mx-auto max-w-5xl flex flex-col gap-4 pb-12">
        <Link
          to="/resume"
          className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground self-start"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to resumes</span>
        </Link>
        <ErrorState
          title="Resume not found"
          description={detailError?.message || 'Unable to load this resume.'}
          onRetry={() => fetchOne(id).catch(() => {})}
        />
      </div>
    );
  }

  if (!activeResume) return null;

  const showErrorCard =
    !isAnalyzing &&
    (Boolean(analyzeError) || activeResume.status === 'failed');
  const errorCopy = getAnalysisErrorCopy(
    analyzeError,
    activeResume.failureCode,
  );

  const ats = activeAnalysis?.atsChecks;
  const atsItems = ats
    ? [
        {
          key: 'contact',
          label: 'Contact information detected',
          ok: ats.hasContactInfo,
          explanation: ats.hasContactInfo
            ? 'Includes an email, phone number, or portfolio/profile link.'
            : 'Add a clear email address, phone number, or GitHub/LinkedIn link near the top.',
        },
        {
          key: 'skills',
          label: 'Dedicated skills section',
          ok: ats.hasSkillsSection,
          explanation: ats.hasSkillsSection
            ? 'Found a clear Skills or Technologies section heading.'
            : 'Include a "Skills" or "Technical Skills" heading so ATS parsers index your tools.',
        },
        {
          key: 'education',
          label: 'Education section',
          ok: ats.hasEducation,
          explanation: ats.hasEducation
            ? 'Found a clear Education section heading.'
            : 'Add an "Education" heading with your degree, institution, or coursework.',
        },
        {
          key: 'experience',
          label: 'Experience or projects section',
          ok: ats.hasExperienceOrProjects,
          explanation: ats.hasExperienceOrProjects
            ? 'Found an Experience or Projects section heading.'
            : 'Use a standard "Experience" or "Projects" heading to structure your work.',
        },
        {
          key: 'length',
          label: `Document length (${ats.lengthAssessment.replace('_', ' ')})`,
          ok: ats.lengthAssessment === 'good',
          warning: ats.lengthAssessment !== 'good',
          explanation:
            ats.lengthAssessment === 'good'
              ? 'Word count sits in the recommended 150–1,000 word range.'
              : ats.lengthAssessment === 'too_short'
                ? 'Under 150 words. Expand your project descriptions and impact bullets.'
                : 'Over 1,000 words. Tighten older bullets to keep your resume scannable.',
        },
        {
          key: 'quantified',
          label: 'Quantified achievements',
          ok: ats.hasQuantifiedAchievements,
          explanation: ats.hasQuantifiedAchievements
            ? 'Found action verbs paired with metrics, percentages, or scale indicators.'
            : 'Pair strong action verbs with measurable results (%, $, latency, user counts).',
        },
      ]
    : [];

  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-6 pb-12">
      <div className="flex flex-col gap-3">
        <Link
          to="/resume"
          className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground self-start"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to resumes</span>
        </Link>

        <PageHeader
          eyebrow={activeResume.isPrimary ? 'Primary resume' : 'Resume analysis'}
          title={activeResume.label}
          description={
            activeAnalysis?.createdAt
              ? `Analyzed on ${formatDate(activeAnalysis.createdAt)} · ${activeResume.file?.originalName}`
              : `${activeResume.file?.originalName} · Not analyzed yet`
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={downloading}
                onClick={handleDownload}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={isAnalyzing}
                disabled={isAnalyzing}
                onClick={handleAnalyze}
              >
                {activeAnalysis ? (
                  <>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Re-analyze</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Analyze resume</span>
                  </>
                )}
              </Button>
            </div>
          }
        />
      </div>

      {isAnalyzing && (
        <Card variant="raised">
          <CardContent className="py-8 flex items-center gap-4">
            <Spinner size="md" label="Analyzing resume" />
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold text-foreground">
                Analyzing, this can take up to 30 seconds
              </p>
              <p className="text-xs text-muted">
                Contact details are stripped before AI analysis. Extracted skills, strengths, gaps, and ATS checks will appear here automatically.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {showErrorCard && (
        <Card>
          <CardContent className="py-6 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="h-5 w-5 text-danger-text shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-base font-semibold text-foreground">
                  {errorCopy.title}
                </h2>
                <p className="text-sm text-muted">{errorCopy.description}</p>
              </div>
            </div>
            {errorCopy.canRetry && (
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAnalyze}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!isAnalyzing && !activeAnalysis && !showErrorCard && (
        <Card variant="raised">
          <CardContent className="py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-base font-semibold text-foreground">
                Ready for AI resume analysis
              </h2>
              <p className="text-sm text-muted">
                Run analysis to extract skills, receive honest strengths and gap feedback, and inspect deterministic ATS checks.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleAnalyze}
              className="shrink-0"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Analyze now</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {!isAnalyzing && activeAnalysis && (
        <>
          <Card variant="raised">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Summary & experience level</CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="accent" className="capitalize">
                    {activeAnalysis.experienceLevel} level
                  </Badge>
                  {activeAnalysis.yearsOfExperience !== null &&
                    activeAnalysis.yearsOfExperience !== undefined && (
                      <Badge variant="neutral" className="font-mono tabular-nums">
                        {activeAnalysis.yearsOfExperience} yr
                        {activeAnalysis.yearsOfExperience === 1 ? '' : 's'} exp
                      </Badge>
                    )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="pb-6">
              <p className="text-sm text-foreground leading-relaxed">
                {activeAnalysis.summary}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>Detected skills</CardTitle>
                  <CardDescription>
                    Review extracted skills, hover or focus the info icon for evidence, and import up to 15 skills into your profile. Imported skills start unverified until you pass an assessment.
                  </CardDescription>
                </div>
                <span className="text-xs font-mono tabular-nums text-muted shrink-0">
                  Profile: {profileSkillCount}/{MAX_PROFILE_SKILLS} skills
                </span>
              </div>
            </CardHeader>
            <CardContent className="pb-6 flex flex-col gap-5">
              {importFeedback && (
                <div
                  role={importFeedback.variant === 'error' ? 'alert' : 'status'}
                  className={`rounded-md border p-3.5 text-sm flex items-start gap-2.5 ${
                    importFeedback.variant === 'error'
                      ? 'bg-danger-subtle border-danger/30 text-danger-text'
                      : importFeedback.variant === 'success'
                        ? 'bg-success-subtle border-success/30 text-success-foreground'
                        : 'bg-surface-raised border-border text-foreground'
                  }`}
                >
                  {importFeedback.variant === 'error' ? (
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{importFeedback.message}</span>
                </div>
              )}

              {groupedSkills.length === 0 ? (
                <p className="text-sm text-muted">
                  No distinct skills were extracted from this resume.
                </p>
              ) : (
                <div className="flex flex-col gap-5">
                  {groupedSkills.map((group) => (
                    <div key={group.category} className="flex flex-col gap-2.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                        {group.label}
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {group.items.map((skill) => {
                          const onProfile = profileSkillKeys.has(skill.key);
                          const isChecked =
                            !onProfile &&
                            (Object.prototype.hasOwnProperty.call(
                              currentSelectionOverrides,
                              skill.key,
                            )
                              ? Boolean(currentSelectionOverrides[skill.key])
                              : true);

                          return (
                            <div
                              key={skill.key}
                              className="rounded-md border border-border bg-surface-raised px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <Checkbox
                                  checked={isChecked}
                                  disabled={onProfile || importingSkills}
                                  aria-label={`Select ${skill.name}`}
                                  onChange={(e) =>
                                    setSelectionOverridesByAnalysis((prev) => ({
                                      ...prev,
                                      [analysisKey]: {
                                        ...(prev[analysisKey] || {}),
                                        [skill.key]: e.target.checked,
                                      },
                                    }))
                                  }
                                />
                                <div className="min-w-0 flex flex-col gap-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-sm font-medium text-foreground truncate">
                                      {skill.name}
                                    </span>
                                    <Badge
                                      variant={
                                        skill.confidence === 'high'
                                          ? 'success'
                                          : skill.confidence === 'medium'
                                            ? 'accent'
                                            : 'neutral'
                                      }
                                      className="capitalize"
                                    >
                                      {skill.confidence}
                                    </Badge>
                                    <Tooltip content={skill.evidence} side="top">
                                      <button
                                        type="button"
                                        aria-label={`Evidence for ${skill.name}: ${skill.evidence}`}
                                        className="inline-flex items-center justify-center h-6 w-6 rounded-full text-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
                                      >
                                        <Info className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </Tooltip>
                                  </div>
                                  {onProfile && (
                                    <span className="text-xs text-muted">
                                      Already on your profile
                                    </span>
                                  )}
                                </div>
                              </div>

                              {!onProfile && isChecked && (
                                <div className="w-32 shrink-0">
                                  <Select
                                    aria-label={`Level for ${skill.name}`}
                                    value={
                                      currentLevelOverrides[skill.key] ||
                                      'beginner'
                                    }
                                    disabled={importingSkills}
                                    options={SKILL_LEVEL_OPTIONS}
                                    onChange={(e) =>
                                      setLevelOverridesByAnalysis((prev) => ({
                                        ...prev,
                                        [analysisKey]: {
                                          ...(prev[analysisKey] || {}),
                                          [skill.key]: e.target.value,
                                        },
                                      }))
                                    }
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {groupedSkills.length > 0 && (
                <div className="pt-2 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-muted">
                    {selectedKeys.length > 15
                      ? 'Select at most 15 skills per import.'
                      : 'Skills added here start unverified until you pass an assessment.'}
                  </span>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={importingSkills}
                    disabled={
                      importingSkills ||
                      selectedKeys.length === 0 ||
                      selectedKeys.length > 15
                    }
                    onClick={handleImportSkills}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Add selected to profile ({selectedKeys.length})</span>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Strengths</CardTitle>
                <CardDescription>
                  What stands out strongly in this resume.
                </CardDescription>
              </CardHeader>
              <CardContent className="pb-6">
                {activeAnalysis.strengths?.length > 0 ? (
                  <ul className="flex flex-col gap-2.5">
                    {activeAnalysis.strengths.map((item, idx) => (
                      <li
                        key={`str-${idx}`}
                        className="flex items-start gap-2.5 text-sm text-foreground"
                      >
                        <CheckCircle2
                          className="h-4 w-4 text-success-foreground shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">No strengths listed.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Gaps & next steps</CardTitle>
                <CardDescription>
                  Turn any gap directly into a structured learning roadmap.
                </CardDescription>
              </CardHeader>
              <CardContent className="pb-6">
                {activeAnalysis.gaps?.length > 0 ? (
                  <ul className="flex flex-col gap-3">
                    {activeAnalysis.gaps.map((gap, idx) => (
                      <li
                        key={`gap-${idx}`}
                        className="rounded-md border border-border-subtle bg-surface-raised p-3 flex flex-col gap-2"
                      >
                        <span className="text-sm text-foreground">{gap}</span>
                        <Link
                          to={`/roadmaps?goal=${encodeURIComponent(gap.slice(0, 120))}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline self-start"
                        >
                          <span>Create roadmap</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">No major gaps identified.</p>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <CardTitle>Suggested roles</CardTitle>
              </div>
              <CardDescription>
                Roles aligned with the experience and skills shown on this resume.
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-6">
              {activeAnalysis.suggestedRoles?.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeAnalysis.suggestedRoles.map((role, idx) => (
                    <div
                      key={`role-${idx}`}
                      className="rounded-md border border-border bg-surface-raised p-3.5 flex flex-col gap-1"
                    >
                      <span className="text-sm font-semibold text-foreground">
                        {role.title}
                      </span>
                      <span className="text-xs text-muted leading-relaxed">
                        {role.fitReason}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted">No role suggestions available.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Improvement tips</CardTitle>
                  <CardDescription>
                    Sorted by priority to guide your next revision.
                  </CardDescription>
                </div>
                <div className="w-44 shrink-0">
                  <Select
                    aria-label="Filter improvement tips by section"
                    value={sectionFilter}
                    options={SECTION_FILTER_OPTIONS}
                    onChange={(e) => setSectionFilter(e.target.value)}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="pb-6">
              {sortedAndFilteredTips.length > 0 ? (
                <ul className="flex flex-col gap-2.5">
                  {sortedAndFilteredTips.map((tip, idx) => (
                    <li
                      key={`tip-${idx}`}
                      className="rounded-md border border-border-subtle bg-surface-raised px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <span className="text-sm text-foreground">{tip.tip}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="neutral" className="capitalize">
                          {tip.section}
                        </Badge>
                        <Badge
                          variant={PRIORITY_VARIANTS[tip.priority] || 'neutral'}
                          className="capitalize"
                        >
                          {tip.priority}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">
                  No improvement tips in this section.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>ATS readiness checklist</CardTitle>
              <CardDescription>
                Deterministic structural checks run directly on your extracted resume text.
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {atsItems.map((check) => (
                  <div
                    key={check.key}
                    className="rounded-md border border-border-subtle bg-surface-raised p-3.5 flex items-start gap-3"
                  >
                    {check.ok ? (
                      <CheckCircle2
                        className="h-4 w-4 text-success-foreground shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : check.warning ? (
                      <AlertTriangle
                        className="h-4 w-4 text-warning-foreground shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="h-4 w-4 text-danger-text shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-foreground">
                        {check.label}
                      </span>
                      <span className="text-xs text-muted">
                        {check.explanation}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
