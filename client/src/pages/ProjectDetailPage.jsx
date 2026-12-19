import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  FolderKanban,
  Globe,
  Lock,
  LogOut,
  MessageSquare,
  MoreVertical,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { KanbanBoard } from '../components/projects/KanbanBoard';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import { ProjectMembersPanel } from '../components/projects/ProjectMembersPanel';
import {
  DeleteProjectModal,
  InviteConnectionModal,
  LeaveProjectModal,
  TransferOwnershipModal,
} from '../components/projects/ProjectModals';
import { ProjectOverview } from '../components/projects/ProjectOverview';
import { TaskDrawer } from '../components/projects/TaskDrawer';
import {
  Badge,
  Button,
  Dropdown,
  EmptyState,
  ErrorState,
  Skeleton,
  SkeletonText,
  Tabs,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useProjectStore } from '../store/projectStore';
import { useToastStore } from '../store/toastStore';

export default function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const addToast = useToastStore((s) => s.addToast);
  const currentUser = useAuthStore((s) => s.user);

  const project = useProjectStore((s) => s.activeProject);
  const tasks = useProjectStore((s) => s.activeProjectTasks);
  const status = useProjectStore((s) => s.activeProjectStatus);
  const error = useProjectStore((s) => s.activeProjectError);
  const removedReason = useProjectStore((s) => s.activeRemovedReason);
  const activePending = useProjectStore((s) => s.activePending);

  const fetchProjectDetail = useProjectStore((s) => s.fetchProjectDetail);
  const fetchProjectPending = useProjectStore((s) => s.fetchProjectPending);
  const joinProjectChannel = useProjectStore((s) => s.joinProjectChannel);
  const leaveProjectChannel = useProjectStore((s) => s.leaveProjectChannel);
  const updateProject = useProjectStore((s) => s.updateProject);
  const updateProjectStatus = useProjectStore((s) => s.updateProjectStatus);
  const transferOwnership = useProjectStore((s) => s.transferOwnership);
  const leaveProject = useProjectStore((s) => s.leaveProject);
  const removeMember = useProjectStore((s) => s.removeMember);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const requestToJoin = useProjectStore((s) => s.requestToJoin);
  const inviteMember = useProjectStore((s) => s.inviteMember);
  const acceptInvite = useProjectStore((s) => s.acceptInvite);
  const declineInvite = useProjectStore((s) => s.declineInvite);
  const cancelInvite = useProjectStore((s) => s.cancelInvite);
  const createTask = useProjectStore((s) => s.createTask);
  const updateTask = useProjectStore((s) => s.updateTask);
  const moveTaskOptimistic = useProjectStore((s) => s.moveTaskOptimistic);
  const deleteTask = useProjectStore((s) => s.deleteTask);

  const tabParam = searchParams.get('tab');
  const activeTab = tabParam === 'members' ? 'members' : 'board';
  const taskParam = searchParams.get('task');

  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);

  useEffect(() => {
    if (!id) return undefined;
    fetchProjectDetail(id)
      .then((data) => {
        if (data?.project?.isMember) {
          joinProjectChannel(id);
          if (data.project.myRole === 'owner') {
            fetchProjectPending(id).catch(() => {});
          }
        }
      })
      .catch(() => {});

    return () => {
      leaveProjectChannel(id);
    };
  }, [
    id,
    fetchProjectDetail,
    fetchProjectPending,
    joinProjectChannel,
    leaveProjectChannel,
  ]);

  // Selected task derives from explicit state or URL ?task=<number> param

  // React to real-time project removal / deletion / archive
  useEffect(() => {
    if (!removedReason) return;
    if (removedReason === 'archived') {
      addToast({
        variant: 'info',
        title: 'Project archived',
        description: 'This project is now read-only.',
      });
      return;
    }
    const msg =
      removedReason === 'deleted'
        ? 'This project was deleted by its owner.'
        : removedReason === 'removed'
          ? 'You were removed from this project.'
          : 'You left this project.';
    addToast({ variant: 'info', title: msg });
    navigate('/projects', { replace: true });
  }, [removedReason, addToast, navigate]);

  const selectedTask = useMemo(() => {
    if (selectedTaskId) {
      const byId = tasks.find((t) => t.id === selectedTaskId);
      if (byId) return byId;
    }
    if (taskParam && Array.isArray(tasks) && tasks.length > 0) {
      const num = Number(taskParam);
      if (Number.isInteger(num)) {
        return tasks.find((t) => t.number === num) || null;
      }
    }
    return null;
  }, [tasks, selectedTaskId, taskParam]);

  const handleCloseTaskDrawer = () => {
    setSelectedTaskId(null);
    if (searchParams.has('task')) {
      const next = new URLSearchParams(searchParams);
      next.delete('task');
      setSearchParams(next, { replace: true });
    }
  };

  const handleSelectTask = (task) => {
    setSelectedTaskId(task.id);
    const next = new URLSearchParams(searchParams);
    next.set('task', String(task.number));
    setSearchParams(next, { replace: true });
  };

  const handleTabChange = (nextTab) => {
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'board') {
      next.delete('tab');
    } else {
      next.set('tab', nextTab);
    }
    setSearchParams(next, { replace: true });
  };

  if (status === 'loading') {
    return (
      <div className="mx-auto max-w-6xl flex flex-col gap-6">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-10 w-80" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((col) => (
            <div
              key={col}
              className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-3"
            >
              <Skeleton className="h-5 w-24" />
              <SkeletonText lines={3} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (status === 'not_found') {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="Project not found"
          description="This project may be private, deleted, or unavailable to your account."
          action={
            <Link to="/projects">
              <Button type="button" variant="primary" size="sm">
                Back to projects
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (status === 'error' || !project) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <ErrorState
          title="Could not load project"
          description={error || 'Please try again.'}
          onRetry={() => fetchProjectDetail(id).catch(() => {})}
        />
      </div>
    );
  }

  // Non-member limited overview
  if (!project.isMember) {
    return (
      <ProjectOverview
        project={project}
        onRequestJoin={async (msg) => {
          await requestToJoin(project.id, msg);
          addToast({ variant: 'success', title: 'Join request sent' });
        }}
        onAcceptInvite={async (inviteId) => {
          await acceptInvite(inviteId);
          addToast({ variant: 'success', title: `Joined ${project.title}` });
          await fetchProjectDetail(project.id);
          joinProjectChannel(project.id);
        }}
        onDeclineInvite={async (inviteId) => {
          await declineInvite(inviteId);
          addToast({ variant: 'info', title: 'Invitation declined' });
          navigate('/projects', { replace: true });
        }}
        onCancelRequest={async (inviteId) => {
          await cancelInvite(inviteId);
          await fetchProjectDetail(project.id, { silent: true });
          addToast({ variant: 'info', title: 'Join request cancelled' });
        }}
      />
    );
  }

  const isOwner = project.owner === currentUser?.id;
  const isActive = project.status === 'active';

  const handleStatusChange = async (nextStatus) => {
    try {
      await updateProjectStatus(project.id, nextStatus);
      addToast({
        variant: 'success',
        title:
          nextStatus === 'active'
            ? 'Project restored to active'
            : nextStatus === 'completed'
              ? 'Project marked as completed'
              : 'Project archived',
      });
    } catch (err) {
      addToast({
        variant: 'danger',
        title: 'Status update failed',
        description: err?.message || 'Unable to change project status.',
      });
    }
  };

  const overflowItems = [];
  if (isOwner) {
    if (isActive) {
      overflowItems.push({
        id: 'edit',
        label: 'Edit project details',
        icon: <Pencil className="h-4 w-4" />,
        onClick: () => setEditModalOpen(true),
      });
      overflowItems.push({
        id: 'complete',
        label: 'Mark as completed',
        icon: <CheckCircle2 className="h-4 w-4" />,
        onClick: () => handleStatusChange('completed'),
      });
      overflowItems.push({
        id: 'archive',
        label: 'Archive project',
        icon: <Archive className="h-4 w-4" />,
        onClick: () => handleStatusChange('archived'),
      });
      overflowItems.push({
        id: 'transfer',
        label: 'Transfer ownership',
        icon: <ArrowRightLeft className="h-4 w-4" />,
        onClick: () => setTransferModalOpen(true),
      });
    } else {
      overflowItems.push({
        id: 'restore',
        label: 'Restore to active',
        icon: <RotateCcw className="h-4 w-4" />,
        onClick: () => handleStatusChange('active'),
      });
      if (project.status === 'completed') {
        overflowItems.push({
          id: 'archive',
          label: 'Archive project',
          icon: <Archive className="h-4 w-4" />,
          onClick: () => handleStatusChange('archived'),
        });
      }
    }
    overflowItems.push({
      id: 'delete',
      label: 'Delete project',
      icon: <Trash2 className="h-4 w-4" />,
      danger: true,
      onClick: () => setDeleteModalOpen(true),
    });
  } else {
    overflowItems.push({
      id: 'leave',
      label: 'Leave project',
      icon: <LogOut className="h-4 w-4" />,
      danger: true,
      onClick: () => setLeaveModalOpen(true),
    });
  }

  return (
    <div className="mx-auto max-w-7xl flex flex-col gap-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 pb-4 border-b border-border-subtle">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Link
                to="/projects"
                className="inline-flex items-center gap-1 hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Projects</span>
              </Link>
              <span aria-hidden="true">/</span>
              <span className="truncate text-foreground font-medium">
                {project.title}
              </span>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                {project.title}
              </h1>
              <Badge
                variant={
                  project.status === 'active'
                    ? 'success'
                    : project.status === 'completed'
                      ? 'accent'
                      : 'neutral'
                }
                className="capitalize"
              >
                {project.status}
              </Badge>
              <Badge variant="neutral">
                {project.visibility === 'public' ? (
                  <Globe className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Lock className="h-3 w-3" aria-hidden="true" />
                )}
                <span className="capitalize">{project.visibility}</span>
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            {project.chatRoom && (
              <Link
                to={`/chat?room=${project.chatRoom}`}
                aria-disabled={project.status === 'archived'}
                onClick={(e) => {
                  if (project.status === 'archived') {
                    e.preventDefault();
                    addToast({
                      variant: 'info',
                      title: 'Team chat archived',
                      description: 'Restore the project to active to reopen team chat.',
                    });
                  }
                }}
              >
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={project.status === 'archived'}
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  <span>Team chat</span>
                </Button>
              </Link>
            )}

            <Dropdown
              align="right"
              trigger={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label="Project options"
                >
                  <MoreVertical className="h-4 w-4" aria-hidden="true" />
                </Button>
              }
              items={overflowItems}
            />
          </div>
        </div>

        {project.description && (
          <p className="text-sm text-muted max-w-3xl leading-relaxed">
            {project.description}
          </p>
        )}
      </div>

      {!isActive && (
        <div
          role="status"
          className="rounded-lg border border-border bg-surface-raised px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm text-muted">
            This project is{' '}
            <span className="font-semibold text-foreground">
              {project.status}
            </span>
            . Boards, tasks, and invitations are read-only.
          </p>
          {isOwner && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleStatusChange('active')}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restore to active</span>
            </Button>
          )}
        </div>
      )}

      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        items={[
          {
            value: 'board',
            label: 'Board',
            content: (
              <KanbanBoard
                project={project}
                tasks={tasks}
                currentUserId={currentUser?.id}
                onSelectTask={handleSelectTask}
                onCreateTask={async (payload) => {
                  try {
                    await createTask(project.id, payload);
                  } catch (err) {
                    addToast({
                      variant: 'danger',
                      title: 'Could not create task',
                      description: err?.message || 'Please try again.',
                    });
                    throw err;
                  }
                }}
                onMoveTask={async (taskId, payload) => {
                  try {
                    await moveTaskOptimistic(project.id, taskId, payload);
                  } catch (err) {
                    addToast({
                      variant: 'danger',
                      title:
                        err?.code === 'VERSION_CONFLICT'
                          ? 'Board refreshed'
                          : 'Move failed',
                      description:
                        err?.message || 'Task position could not be saved.',
                    });
                  }
                }}
              />
            ),
          },
          {
            value: 'members',
            label: `Members (${project.memberCount})`,
            content: (
              <ProjectMembersPanel
                project={project}
                currentUserId={currentUser?.id}
                pendingRequests={activePending.requests}
                pendingInvites={activePending.invites}
                onOpenInviteModal={() => setInviteModalOpen(true)}
                onAcceptRequest={async (inviteId) => {
                  try {
                    await acceptInvite(inviteId);
                    await fetchProjectDetail(project.id, { silent: true });
                    addToast({ variant: 'success', title: 'Member added to team' });
                  } catch (err) {
                    addToast({
                      variant: 'danger',
                      title: 'Could not accept request',
                      description: err?.message || 'Please try again.',
                    });
                  }
                }}
                onDeclineRequest={async (inviteId) => {
                  try {
                    await declineInvite(inviteId);
                    addToast({ variant: 'info', title: 'Join request declined' });
                  } catch (err) {
                    addToast({
                      variant: 'danger',
                      title: 'Action failed',
                      description: err?.message || 'Please try again.',
                    });
                  }
                }}
                onCancelInvite={async (inviteId) => {
                  try {
                    await cancelInvite(inviteId);
                    addToast({ variant: 'info', title: 'Invitation cancelled' });
                  } catch (err) {
                    addToast({
                      variant: 'danger',
                      title: 'Action failed',
                      description: err?.message || 'Please try again.',
                    });
                  }
                }}
                onRemoveMember={async (uid) => {
                  try {
                    await removeMember(project.id, uid);
                    await fetchProjectDetail(project.id, { silent: true });
                    addToast({ variant: 'info', title: 'Member removed from project' });
                  } catch (err) {
                    addToast({
                      variant: 'danger',
                      title: 'Could not remove member',
                      description: err?.message || 'Please try again.',
                    });
                  }
                }}
              />
            ),
          },
        ]}
      />

      <TaskDrawer
        open={Boolean(selectedTask)}
        task={selectedTask}
        project={project}
        onClose={handleCloseTaskDrawer}
        onSave={async (taskId, payload) => {
          const updated = await updateTask(project.id, taskId, payload);
          addToast({ variant: 'success', title: `Task #${updated.number} updated` });
          return updated;
        }}
        onDelete={async (taskId) => {
          await deleteTask(project.id, taskId);
          addToast({ variant: 'info', title: 'Task deleted' });
        }}
      />

      <ProjectFormModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        mode="edit"
        initialProject={project}
        onSubmit={async (payload) => {
          await updateProject(project.id, payload);
          addToast({ variant: 'success', title: 'Project updated' });
        }}
      />

      <InviteConnectionModal
        open={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        project={project}
        pendingInvites={activePending.invites}
        onInvite={async (payload) => {
          await inviteMember(project.id, payload);
          addToast({ variant: 'success', title: 'Invitation sent' });
        }}
      />

      <TransferOwnershipModal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        project={project}
        onTransfer={async (uid) => {
          await transferOwnership(project.id, uid);
          await fetchProjectDetail(project.id, { silent: true });
          addToast({ variant: 'success', title: 'Project ownership transferred' });
        }}
      />

      <DeleteProjectModal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        projectTitle={project.title}
        onDelete={async (confirmTitle) => {
          await deleteProject(project.id, confirmTitle);
          addToast({ variant: 'info', title: 'Project deleted' });
          navigate('/projects', { replace: true });
        }}
      />

      <LeaveProjectModal
        open={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
        projectTitle={project.title}
        onLeave={async () => {
          await leaveProject(project.id);
          addToast({ variant: 'info', title: `Left ${project.title}` });
          navigate('/projects', { replace: true });
        }}
      />
    </div>
  );
}
