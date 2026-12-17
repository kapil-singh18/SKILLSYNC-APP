import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Clock,
  Compass,
  MapPin,
  Plus,
  Search,
  Settings,
  Users,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  OPPORTUNITY_EXPERIENCE_LABELS,
  OPPORTUNITY_STATUS_META,
  OPPORTUNITY_TYPE_LABELS,
  OPPORTUNITY_TYPE_OPTIONS,
  OPPORTUNITY_WORK_MODE_LABELS,
  OPPORTUNITY_WORK_MODE_OPTIONS,
  formatOpportunityStipend,
  getDeadlineInfo,
} from '../api/opportunities';
import { OPPORTUNITY_APPLICATION_STATUS_META } from '../api/applications';
import { FitRing } from '../components/jobs/FitRing';
import { OpportunityFormModal } from '../components/opportunities/OpportunityFormModal';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  SkeletonText,
  Tabs,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useOpportunityStore } from '../store/opportunityStore';
import { useProfileStore } from '../store/profileStore';
import { useToastStore } from '../store/toastStore';

function OpportunitiesGridSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <Card key={i}>
          <CardContent className="py-5 flex flex-col gap-3">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
            <SkeletonText lines={2} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function OpportunitiesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const isMentor = user?.role === 'mentor';
  const addToast = useToastStore((s) => s.addToast);

  const profile = useProfileStore((s) => s.profile);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);

  const items = useOpportunityStore((s) => s.items);
  const pagination = useOpportunityStore((s) => s.pagination);
  const browseStatus = useOpportunityStore((s) => s.browseStatus);
  const browseError = useOpportunityStore((s) => s.browseError);

  const myPosts = useOpportunityStore((s) => s.myPosts);
  const quota = useOpportunityStore((s) => s.quota);
  const mineStatus = useOpportunityStore((s) => s.mineStatus);
  const mineError = useOpportunityStore((s) => s.mineError);

  const browseOpportunities = useOpportunityStore((s) => s.browseOpportunities);
  const fetchMyOpportunities = useOpportunityStore(
    (s) => s.fetchMyOpportunities,
  );
  const createOpportunity = useOpportunityStore((s) => s.createOpportunity);
  const updateOpportunity = useOpportunityStore((s) => s.updateOpportunity);

  const rawTab = searchParams.get('tab');
  const activeTab =
    rawTab === 'mine' && isMentor ? 'mine' : 'browse';

  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [skill, setSkill] = useState('');
  const [location, setLocation] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingPost, setEditingPost] = useState(null);

  useEffect(() => {
    fetchProfile().catch(() => {});
  }, [fetchProfile]);

  const viewerSkillKeys = useMemo(() => {
    const skills = profile?.skills || [];
    return new Set(
      skills.map((s) => (s.key || s.name || '').toLowerCase()).filter(Boolean),
    );
  }, [profile?.skills]);

  useEffect(() => {
    if (activeTab === 'mine' && isMentor) {
      fetchMyOpportunities().catch(() => {});
    } else {
      browseOpportunities({
        q: q.trim(),
        type,
        workMode,
        skill: skill.trim(),
        location: location.trim(),
        page,
      }).catch(() => {});
    }
  }, [
    activeTab,
    isMentor,
    page,
    type,
    workMode,
    browseOpportunities,
    fetchMyOpportunities,
    q,
    skill,
    location,
  ]);

  const handleTabChange = (nextTab) => {
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    browseOpportunities({
      q: q.trim(),
      type,
      workMode,
      skill: skill.trim(),
      location: location.trim(),
      page: 1,
    }).catch(() => {});
  };

  const handleClearFilters = () => {
    setQ('');
    setType('');
    setWorkMode('');
    setSkill('');
    setLocation('');
    setPage(1);
  };

  const handleFormSubmit = async (payload) => {
    if (editingPost) {
      await updateOpportunity(editingPost.id, payload);
      addToast({ variant: 'success', title: 'Opportunity updated' });
      setEditingPost(null);
      setFormOpen(false);
      fetchMyOpportunities().catch(() => {});
      return;
    }

    const res = await createOpportunity(payload);
    addToast({
      variant: 'success',
      title:
        res.opportunity?.status === 'draft'
          ? 'Draft saved'
          : 'Opportunity published',
    });
    setFormOpen(false);
    setSearchParams({ tab: 'mine' }, { replace: true });
    fetchMyOpportunities().catch(() => {});
  };

  const openCreateModal = () => {
    setEditingPost(null);
    if (isMentor && !quota) {
      fetchMyOpportunities().catch(() => {});
    }
    setFormOpen(true);
  };

  const renderBrowseTab = () => (
    <div className="flex flex-col gap-5">
      <form
        onSubmit={handleFilterSubmit}
        className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-3.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <Input
              label="Search"
              placeholder="Title, organization, or keywords"
              value={q}
              leftIcon={<Search className="h-4 w-4" />}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            label="Type"
            value={type}
            options={OPPORTUNITY_TYPE_OPTIONS}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          />
          <Select
            label="Work mode"
            value={workMode}
            options={OPPORTUNITY_WORK_MODE_OPTIONS}
            onChange={(e) => {
              setWorkMode(e.target.value);
              setPage(1);
            }}
          />
          <Input
            label="Skill"
            placeholder="e.g. React, Python"
            value={skill}
            onChange={(e) => {
              setSkill(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-full sm:w-64">
            <Input
              label="Location"
              placeholder="City or country"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setPage(1);
              }}
            />
          </div>
          {(q || type || workMode || skill || location) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
            >
              Clear filters
            </Button>
          )}
        </div>
      </form>

      {browseStatus === 'loading' && items.length === 0 ? (
        <OpportunitiesGridSkeleton />
      ) : browseStatus === 'error' ? (
        <ErrorState
          title="Could not load opportunities"
          description={browseError || 'Please try again.'}
          onRetry={() =>
            browseOpportunities({ q, type, workMode, skill, location, page }).catch(
              () => {},
            )
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-6 w-6" />}
          title="No open opportunities match right now"
          description={
            q || type || workMode || skill || location
              ? 'Try clearing or widening your filters to see more mentor opportunities.'
              : 'Mentors haven’t posted open opportunities matching this view yet.'
          }
          action={
            q || type || workMode || skill || location ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleClearFilters}
              >
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {items.map((opp) => {
              const stipend = formatOpportunityStipend(opp);
              const deadline = getDeadlineInfo(opp.applyDeadline);
              const appliedMeta = opp.myApplicationStatus
                ? OPPORTUNITY_APPLICATION_STATUS_META[opp.myApplicationStatus]
                : null;

              return (
                <Card
                  key={opp.id}
                  variant="interactive"
                  className="flex flex-col justify-between"
                >
                  <CardContent className="py-5 flex flex-col gap-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 flex flex-col gap-1">
                        <Link
                          to={`/opportunities/${opp.id}`}
                          className="font-display text-base font-semibold text-foreground hover:text-accent-text line-clamp-2"
                        >
                          {opp.title}
                        </Link>
                        <p className="text-xs text-muted truncate">
                          {[
                            opp.organization || 'Mentor opportunity',
                            OPPORTUNITY_WORK_MODE_LABELS[opp.workMode] || opp.workMode,
                            opp.location,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>

                      {typeof opp.fit?.score === 'number' && !opp.fit?.needsProfile && (
                        <FitRing
                          score={opp.fit.score}
                          confidence={opp.fit.confidence}
                          size={46}
                          showLabel={false}
                        />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="neutral">
                        {OPPORTUNITY_TYPE_LABELS[opp.type] || opp.type}
                      </Badge>
                      <Badge variant="neutral">
                        {OPPORTUNITY_EXPERIENCE_LABELS[opp.experienceLevel] ||
                          opp.experienceLevel}
                      </Badge>
                      {opp.version > 1 && <Badge variant="accent">Updated</Badge>}
                      {deadline.closesSoon && (
                        <Badge variant="warning">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>Closes soon</span>
                        </Badge>
                      )}
                      {opp.hasApplied && (
                        <Badge variant={appliedMeta?.variant || 'success'}>
                          Applied{appliedMeta ? ` · ${appliedMeta.label}` : ''}
                        </Badge>
                      )}
                    </div>

                    {(stipend || deadline.label) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        {stipend && (
                          <span className="font-mono tabular-nums font-medium text-foreground">
                            {stipend}
                          </span>
                        )}
                        {deadline.label && (
                          <span
                            className={
                              deadline.closesSoon
                                ? 'text-warning-foreground font-medium'
                                : 'text-muted'
                            }
                          >
                            {deadline.label}
                          </span>
                        )}
                      </div>
                    )}

                    {Array.isArray(opp.requiredSkills) &&
                      opp.requiredSkills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {opp.requiredSkills.slice(0, 6).map((skillName) => {
                            const matched = viewerSkillKeys.has(
                              skillName.toLowerCase(),
                            );
                            return (
                              <Badge
                                key={skillName}
                                variant={matched ? 'success' : 'neutral'}
                              >
                                {skillName}
                              </Badge>
                            );
                          })}
                          {opp.requiredSkills.length > 6 && (
                            <span className="text-xs font-mono tabular-nums text-muted self-center">
                              +{opp.requiredSkills.length - 6}
                            </span>
                          )}
                        </div>
                      )}
                  </CardContent>

                  <div className="px-6 pb-5 pt-3 border-t border-border-subtle flex items-center justify-between gap-3">
                    {opp.poster ? (
                      <Link
                        to={`/u/${opp.poster.id}`}
                        className="inline-flex items-center gap-2 min-w-0 hover:text-accent-text"
                      >
                        <Avatar
                          src={opp.poster.avatar?.url || ''}
                          name={opp.poster.name}
                          size="xs"
                        />
                        <span className="text-xs font-medium text-foreground truncate">
                          {opp.poster.name}
                        </span>
                      </Link>
                    ) : (
                      <span />
                    )}

                    <Link to={`/opportunities/${opp.id}`} className="shrink-0">
                      <Button type="button" variant="secondary" size="sm">
                        View details
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </>
      )}
    </div>
  );

  const renderMineTab = () => {
    if (mineStatus === 'loading' && myPosts.length === 0) {
      return <OpportunitiesGridSkeleton />;
    }

    if (mineStatus === 'error') {
      return (
        <ErrorState
          title="Could not load your posts"
          description={mineError || 'Please try again.'}
          onRetry={() => fetchMyOpportunities().catch(() => {})}
        />
      );
    }

    if (myPosts.length === 0) {
      return (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="No opportunities posted yet"
          description="Post an internship, project, part-time role, or referral opportunity to connect with learners."
          action={
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={openCreateModal}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Post opportunity</span>
            </Button>
          }
        />
      );
    }

    return (
      <div className="flex flex-col gap-4">
        {quota && (
          <div className="rounded-lg border border-border bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
            <span>
              Active open posts:{' '}
              <span className="font-mono tabular-nums font-semibold text-foreground">
                {quota.openCount}/{quota.maxOpen}
              </span>
            </span>
            <span>
              Daily creation quota remaining:{' '}
              <span className="font-mono tabular-nums font-semibold text-foreground">
                {quota.remainingDailyCreate}/{quota.maxDailyCreate}
              </span>
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {myPosts.map((post) => {
            const statusMeta =
              OPPORTUNITY_STATUS_META[post.status] || OPPORTUNITY_STATUS_META.open;
            const submittedCount = post.statusCounts?.submitted ?? 0;
            const totalApplicants = post.statusCounts?.total ?? post.applicantCount ?? 0;

            return (
              <Card key={post.id} className="flex flex-col justify-between">
                <CardContent className="py-5 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/opportunities/manage/${post.id}`}
                        className="font-display text-base font-semibold text-foreground hover:text-accent-text line-clamp-2"
                      >
                        {post.title}
                      </Link>
                      <p className="text-xs text-muted mt-0.5 truncate">
                        {[
                          post.organization || 'Mentor opportunity',
                          OPPORTUNITY_TYPE_LABELS[post.type] || post.type,
                          OPPORTUNITY_WORK_MODE_LABELS[post.workMode] ||
                            post.workMode,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono tabular-nums font-medium text-foreground">
                        {totalApplicants}
                      </span>{' '}
                      applicant{totalApplicants === 1 ? '' : 's'}
                    </span>
                    {submittedCount > 0 && (
                      <Badge variant="accent">
                        <span className="font-mono tabular-nums">
                          {submittedCount}
                        </span>{' '}
                        new
                      </Badge>
                    )}
                    {post.location && (
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{post.location}</span>
                      </span>
                    )}
                  </div>
                </CardContent>

                <div className="px-6 pb-5 pt-3 border-t border-border-subtle flex flex-wrap items-center justify-end gap-2">
                  {(post.status === 'draft' || post.status === 'open') && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingPost(post);
                        setFormOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                  )}
                  <Link to={`/opportunities/manage/${post.id}`}>
                    <Button type="button" variant="secondary" size="sm">
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Manage applicants</span>
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-6 pb-12">
      <PageHeader
        eyebrow="Mentor network"
        title="Opportunities"
        description="Explore real internships, projects, part-time roles, and referrals posted by verified SkillSync mentors."
        action={
          isMentor ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={openCreateModal}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Post opportunity</span>
            </Button>
          ) : null
        }
      />

      {isMentor ? (
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          items={[
            { value: 'browse', label: 'Browse', content: renderBrowseTab() },
            {
              value: 'mine',
              label:
                myPosts.length > 0 ? `My posts (${myPosts.length})` : 'My posts',
              content: renderMineTab(),
            },
          ]}
        />
      ) : (
        renderBrowseTab()
      )}

      {isMentor && (
        <OpportunityFormModal
          open={formOpen}
          mode={editingPost ? 'edit' : 'create'}
          initialData={editingPost}
          quota={quota}
          onClose={() => {
            setFormOpen(false);
            setEditingPost(null);
          }}
          onSubmit={handleFormSubmit}
        />
      )}
    </div>
  );
}
