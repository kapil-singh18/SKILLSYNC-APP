import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Compass,
  FolderKanban,
  Globe,
  Lock,
  Mail,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { JoinRequestModal } from '../components/projects/ProjectModals';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  ProgressBar,
  Skeleton,
  SkeletonText,
  Tabs,
} from '../components/ui';
import { useProjectStore } from '../store/projectStore';
import { useToastStore } from '../store/toastStore';

const STATUS_FILTERS = [
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
  { value: 'all', label: 'All' },
];

function StatusBadge({ status }) {
  const variant =
    status === 'active'
      ? 'success'
      : status === 'completed'
        ? 'accent'
        : 'neutral';
  return (
    <Badge variant={variant} className="capitalize">
      {status}
    </Badge>
  );
}

export default function ProjectsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const addToast = useToastStore((s) => s.addToast);

  const initialTabParam = searchParams.get('tab');
  const activeTab = ['mine', 'explore', 'invitations'].includes(initialTabParam)
    ? initialTabParam
    : 'mine';

  const myProjects = useProjectStore((s) => s.myProjects);
  const myProjectsStatus = useProjectStore((s) => s.myProjectsStatus);
  const myProjectsFilter = useProjectStore((s) => s.myProjectsFilter);
  const exploreItems = useProjectStore((s) => s.exploreItems);
  const explorePagination = useProjectStore((s) => s.explorePagination);
  const exploreStatus = useProjectStore((s) => s.exploreStatus);
  const invitations = useProjectStore((s) => s.invitations);
  const sentRequests = useProjectStore((s) => s.sentRequests);
  const invitationsStatus = useProjectStore((s) => s.invitationsStatus);

  const fetchMyProjects = useProjectStore((s) => s.fetchMyProjects);
  const fetchExploreProjects = useProjectStore((s) => s.fetchExploreProjects);
  const fetchInvitations = useProjectStore((s) => s.fetchInvitations);
  const createProject = useProjectStore((s) => s.createProject);
  const requestToJoin = useProjectStore((s) => s.requestToJoin);
  const acceptInvite = useProjectStore((s) => s.acceptInvite);
  const declineInvite = useProjectStore((s) => s.declineInvite);
  const cancelInvite = useProjectStore((s) => s.cancelInvite);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [joinTarget, setJoinTarget] = useState(null);
  const [exploreQuery, setExploreQuery] = useState('');
  const [exploreSkill, setExploreSkill] = useState('');
  const [explorePage, setExplorePage] = useState(1);
  const [actionBusyId, setActionBusyId] = useState('');

  const handleTabChange = (nextTab) => {
    setSearchParams(nextTab === 'mine' ? {} : { tab: nextTab }, {
      replace: true,
    });
  };

  useEffect(() => {
    fetchMyProjects(myProjectsFilter).catch(() => {});
    fetchInvitations().catch(() => {});
  }, [fetchMyProjects, fetchInvitations, myProjectsFilter]);

  const loadExplore = useCallback(
    (pageOverride = explorePage) => {
      fetchExploreProjects({
        q: exploreQuery.trim(),
        skill: exploreSkill.trim(),
        page: pageOverride,
      }).catch(() => {});
    },
    [fetchExploreProjects, exploreQuery, exploreSkill, explorePage],
  );

  useEffect(() => {
    if (activeTab !== 'explore') return;
    const timer = setTimeout(() => {
      loadExplore(explorePage);
    }, 200);
    return () => clearTimeout(timer);
  }, [activeTab, explorePage, loadExplore]);

  const handleCreateProject = async (payload) => {
    const created = await createProject(payload);
    addToast({ variant: 'success', title: 'Project created' });
    if (created?.id) {
      navigate(`/projects/${created.id}`);
    }
  };

  const handleInviteAction = async (id, fn, successTitle, redirectProjectId) => {
    setActionBusyId(id);
    try {
      await fn();
      addToast({ variant: 'success', title: successTitle });
      if (redirectProjectId) {
        fetchMyProjects(myProjectsFilter).catch(() => {});
        navigate(`/projects/${redirectProjectId}`);
      }
    } catch (err) {
      addToast({
        variant: 'danger',
        title: 'Action failed',
        description: err?.message || 'Please try again.',
      });
    } finally {
      setActionBusyId('');
    }
  };

  const mineContent = (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-md bg-surface border border-border">
          {STATUS_FILTERS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => fetchMyProjects(opt.value).catch(() => {})}
              className={`min-h-[34px] px-3 py-1 rounded-sm text-xs font-medium transition-colors cursor-pointer ${
                myProjectsFilter === opt.value
                  ? 'bg-surface-raised text-foreground shadow-sm'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <span className="text-xs font-mono tabular-nums text-muted">
          {myProjects.length} {myProjects.length === 1 ? 'project' : 'projects'}
        </span>
      </div>

      {myProjectsStatus === 'loading' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <Card key={n}>
              <CardContent className="py-5 flex flex-col gap-3">
                <Skeleton className="h-5 w-2/3" />
                <SkeletonText lines={2} />
                <Skeleton className="h-2 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : myProjectsStatus === 'error' ? (
        <ErrorState
          title="Could not load your projects"
          description="Try refreshing to fetch your team projects."
          onRetry={() => fetchMyProjects(myProjectsFilter).catch(() => {})}
        />
      ) : myProjects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title={
            myProjectsFilter === 'active'
              ? 'No active team projects'
              : `No ${myProjectsFilter === 'all' ? '' : `${myProjectsFilter} `}projects found`
          }
          description="Create a collaborative project to plan sprints on a shared Kanban board, or explore open projects looking for your skills."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setCreateModalOpen(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create project</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleTabChange('explore')}
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                <span>Explore projects</span>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {myProjects.map((project) => {
            const totalTasks = project.taskStats?.total ?? 0;
            const doneTasks = project.taskStats?.done ?? 0;
            return (
              <Card key={project.id} variant="interactive" className="flex flex-col">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2 pb-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <StatusBadge status={project.status} />
                      <Badge variant="neutral">
                        {project.visibility === 'public' ? (
                          <Globe className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span className="capitalize">{project.visibility}</span>
                      </Badge>
                    </div>
                    <Badge variant={project.myRole === 'owner' ? 'accent' : 'neutral'}>
                      {project.myRole === 'owner' ? 'Owner' : 'Member'}
                    </Badge>
                  </div>
                  <Link
                    to={`/projects/${project.id}`}
                    className="hover:text-accent-text transition-colors"
                  >
                    <CardTitle className="truncate">{project.title}</CardTitle>
                  </Link>
                </CardHeader>

                <CardContent className="flex-1 flex flex-col gap-3">
                  {project.description ? (
                    <p className="text-sm text-muted line-clamp-2">
                      {project.description}
                    </p>
                  ) : (
                    <p className="text-xs text-muted italic">
                      No project description yet.
                    </p>
                  )}

                  {Array.isArray(project.lookingFor) &&
                    project.lookingFor.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {project.lookingFor.slice(0, 4).map((skill) => (
                          <span
                            key={skill}
                            className="inline-flex items-center rounded-sm bg-surface-raised border border-border-subtle px-2 py-0.5 text-xs text-muted"
                          >
                            {skill}
                          </span>
                        ))}
                        {project.lookingFor.length > 4 && (
                          <span className="text-xs font-mono tabular-nums text-muted self-center">
                            +{project.lookingFor.length - 4}
                          </span>
                        )}
                      </div>
                    )}

                  <div className="mt-auto pt-2">
                    <ProgressBar
                      value={doneTasks}
                      max={Math.max(1, totalTasks)}
                      label={
                        totalTasks > 0
                          ? `${doneTasks} of ${totalTasks} tasks done`
                          : 'No tasks created yet'
                      }
                      showValue={totalTasks > 0}
                    />
                  </div>
                </CardContent>

                <CardFooter className="border-t border-border-subtle pt-3">
                  <span className="text-xs font-mono tabular-nums text-muted inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {project.memberCount}/{project.maxMembers}
                  </span>
                  <Link to={`/projects/${project.id}`}>
                    <Button type="button" variant="secondary" size="sm">
                      Open board
                    </Button>
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );

  const exploreContent = (
    <div className="flex flex-col gap-5">
      <div className="rounded-lg border border-border bg-surface p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_240px_auto] gap-3 items-end">
        <Input
          label="Search projects"
          leftIcon={<Search className="h-4 w-4" />}
          value={exploreQuery}
          onChange={(e) => {
            setExploreQuery(e.target.value);
            setExplorePage(1);
          }}
          placeholder="Keyword in title, goal, or stack..."
        />
        <Input
          label="Filter by skill"
          value={exploreSkill}
          onChange={(e) => {
            setExploreSkill(e.target.value);
            setExplorePage(1);
          }}
          placeholder="e.g., React, Python"
        />
        {(exploreQuery || exploreSkill) && (
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => {
              setExploreQuery('');
              setExploreSkill('');
              setExplorePage(1);
            }}
          >
            Clear
          </Button>
        )}
      </div>

      {exploreStatus === 'loading' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <Card key={n}>
              <CardContent className="py-5 flex flex-col gap-3">
                <Skeleton className="h-5 w-2/3" />
                <SkeletonText lines={3} />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : exploreStatus === 'error' ? (
        <ErrorState
          title="Could not load public projects"
          description="Try again to discover projects looking for teammates."
          onRetry={() => loadExplore(explorePage)}
        />
      ) : exploreItems.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-6 w-6" />}
          title="No matching public projects"
          description="Adjust your search filters or start your own public project to recruit teammates."
          action={
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setCreateModalOpen(true)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Start a project</span>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {exploreItems.map((item) => {
              const overlapSet = new Set(
                (item.skillOverlap || []).map((s) => s.toLowerCase()),
              );
              return (
                <Card key={item.id} variant="interactive" className="flex flex-col">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2 pb-1">
                      <span className="text-xs font-mono tabular-nums text-muted inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.memberCount}/{item.maxMembers} members
                      </span>
                      {item.skillOverlap?.length > 0 && (
                        <Badge variant="accent" className="font-mono tabular-nums">
                          {item.skillOverlap.length} skill match
                          {item.skillOverlap.length === 1 ? '' : 'es'}
                        </Badge>
                      )}
                    </div>
                    <Link
                      to={`/projects/${item.id}`}
                      className="hover:text-accent-text transition-colors"
                    >
                      <CardTitle className="truncate">{item.title}</CardTitle>
                    </Link>
                  </CardHeader>

                  <CardContent className="flex-1 flex flex-col gap-3">
                    {item.description ? (
                      <p className="text-sm text-muted line-clamp-2">
                        {item.description}
                      </p>
                    ) : (
                      <p className="text-xs text-muted italic">
                        Open team collaboration workspace.
                      </p>
                    )}

                    {Array.isArray(item.lookingFor) &&
                      item.lookingFor.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.lookingFor.map((skill) => (
                            <Badge
                              key={skill}
                              variant={
                                overlapSet.has(skill.toLowerCase())
                                  ? 'accent'
                                  : 'neutral'
                              }
                            >
                              {skill}
                            </Badge>
                          ))}
                        </div>
                      )}

                    {item.owner && (
                      <Link
                        to={`/u/${item.owner.id}`}
                        className="mt-auto pt-2 flex items-center gap-2.5 min-w-0"
                      >
                        <Avatar
                          src={item.owner.avatar?.url || ''}
                          name={item.owner.name}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground truncate">
                            {item.owner.name}
                          </p>
                          {item.owner.headline && (
                            <p className="text-xs text-muted truncate">
                              {item.owner.headline}
                            </p>
                          )}
                        </div>
                      </Link>
                    )}
                  </CardContent>

                  <CardFooter className="border-t border-border-subtle pt-3">
                    <Link
                      to={`/projects/${item.id}`}
                      className="text-xs font-medium text-accent-text hover:underline"
                    >
                      Details
                    </Link>

                    {item.viewerRelationship === 'pending_request' ? (
                      <Badge variant="neutral">Request pending</Badge>
                    ) : item.viewerRelationship === 'pending_invite' ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleTabChange('invitations')}
                      >
                        Invited
                      </Button>
                    ) : item.viewerRelationship === 'cooldown' ? (
                      <Badge variant="warning">Declined recently</Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => setJoinTarget(item)}
                      >
                        Request to join
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>

          {explorePagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={explorePage <= 1}
                onClick={() => setExplorePage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs font-mono tabular-nums text-muted">
                Page {explorePagination.page} of {explorePagination.totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={explorePage >= explorePagination.totalPages}
                onClick={() => setExplorePage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );

  const invitationsContent = (
    <div className="flex flex-col gap-6">
      {invitationsStatus === 'loading' ? (
        <Card>
          <CardContent className="py-6">
            <SkeletonText lines={3} />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                Project invitations{' '}
                <span className="font-mono tabular-nums text-muted text-sm font-normal">
                  ({invitations.length})
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-6 flex flex-col gap-3">
              {invitations.length === 0 ? (
                <EmptyState
                  icon={<Mail className="h-5 w-5" />}
                  title="No pending invitations"
                  description="When a connected teammate invites you to collaborate on a project, it appears here."
                />
              ) : (
                invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-md border border-border bg-surface-raised p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/projects/${inv.project.id}`}
                          className="text-sm font-semibold text-foreground hover:text-accent-text truncate block"
                        >
                          {inv.project.title}
                        </Link>
                        {inv.invitedBy && (
                          <p className="text-xs text-muted">
                            Invited by {inv.invitedBy.name}
                          </p>
                        )}
                      </div>
                      <span className="text-xs font-mono tabular-nums text-muted shrink-0">
                        {inv.project.memberCount}/{inv.project.maxMembers}
                      </span>
                    </div>

                    {inv.message && (
                      <p className="text-xs text-muted border-l-2 border-border pl-2.5">
                        {inv.message}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={actionBusyId === inv.id}
                        onClick={() =>
                          handleInviteAction(
                            inv.id,
                            () => declineInvite(inv.id),
                            'Invitation declined',
                          )
                        }
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Decline</span>
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        loading={actionBusyId === inv.id}
                        onClick={() =>
                          handleInviteAction(
                            inv.id,
                            () => acceptInvite(inv.id),
                            `Joined ${inv.project.title}`,
                            inv.project.id,
                          )
                        }
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Accept</span>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Outgoing join requests{' '}
                <span className="font-mono tabular-nums text-muted text-sm font-normal">
                  ({sentRequests.length})
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-6 flex flex-col gap-3">
              {sentRequests.length === 0 ? (
                <p className="text-sm text-muted">
                  No outgoing join requests. Browse Explore to find public teams looking for your skills.
                </p>
              ) : (
                sentRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-md border border-border bg-surface-raised p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/projects/${req.project.id}`}
                          className="text-sm font-semibold text-foreground hover:text-accent-text truncate block"
                        >
                          {req.project.title}
                        </Link>
                        {req.project.owner && (
                          <p className="text-xs text-muted">
                            Owner: {req.project.owner.name}
                          </p>
                        )}
                      </div>
                      <Badge variant="neutral">Pending</Badge>
                    </div>

                    {req.message && (
                      <p className="text-xs text-muted border-l-2 border-border pl-2.5">
                        {req.message}
                      </p>
                    )}

                    <div className="flex items-center justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        loading={actionBusyId === req.id}
                        onClick={() =>
                          handleInviteAction(
                            req.id,
                            () => cancelInvite(req.id),
                            'Join request cancelled',
                          )
                        }
                      >
                        Cancel request
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl flex flex-col gap-6">
      <PageHeader
        eyebrow="Collaboration"
        title="Projects"
        description="Build together on shared Kanban boards with dedicated private team chat rooms."
        actions={
          <Button
            type="button"
            variant="primary"
            onClick={() => setCreateModalOpen(true)}
            className="whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New project</span>
          </Button>
        }
      />

      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        items={[
          {
            value: 'mine',
            label: 'My projects',
            content: mineContent,
          },
          {
            value: 'explore',
            label: 'Explore',
            content: exploreContent,
          },
          {
            value: 'invitations',
            label:
              invitations.length > 0
                ? `Invitations (${invitations.length})`
                : 'Invitations',
            content: invitationsContent,
          },
        ]}
      />

      <ProjectFormModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        mode="create"
        onSubmit={handleCreateProject}
      />

      <JoinRequestModal
        open={Boolean(joinTarget)}
        onClose={() => setJoinTarget(null)}
        projectTitle={joinTarget?.title}
        onSubmit={async (msg) => {
          if (!joinTarget) return;
          await requestToJoin(joinTarget.id, msg);
          fetchInvitations().catch(() => {});
          addToast({
            variant: 'success',
            title: 'Join request sent',
            description: `Waiting for ${joinTarget.owner?.name || 'the owner'} to review your request.`,
          });
        }}
      />
    </div>
  );
}
