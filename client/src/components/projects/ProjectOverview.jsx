import { useState } from 'react';
import { ArrowLeft, Check, Globe, Lock, Users, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '../ui';
import { JoinRequestModal } from './ProjectModals';

export function ProjectOverview({
  project,
  onRequestJoin,
  onAcceptInvite,
  onDeclineInvite,
  onCancelRequest,
}) {
  const [joinOpen, setJoinOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const isFull = project.memberCount >= project.maxMembers;
  const invite = project.viewerInvite;

  const runAction = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl flex flex-col gap-6">
      <Link
        to="/projects"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground self-start"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to projects</span>
      </Link>

      <Card variant="raised">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2 pb-1">
            <Badge variant={project.visibility === 'public' ? 'accent' : 'neutral'}>
              {project.visibility === 'public' ? (
                <Globe className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Lock className="h-3 w-3" aria-hidden="true" />
              )}
              <span className="capitalize">{project.visibility}</span>
            </Badge>
            <Badge variant={project.status === 'active' ? 'success' : 'neutral'}>
              <span className="capitalize">{project.status}</span>
            </Badge>
            <span className="text-xs font-mono tabular-nums text-muted inline-flex items-center gap-1 ml-auto">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {project.memberCount}/{project.maxMembers} members
            </span>
          </div>
          <CardTitle className="text-2xl">{project.title}</CardTitle>
        </CardHeader>

        <CardContent className="pb-6 flex flex-col gap-5">
          {project.description ? (
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
              {project.description}
            </p>
          ) : (
            <p className="text-sm text-muted italic">
              No project description provided yet.
            </p>
          )}

          {Array.isArray(project.lookingFor) && project.lookingFor.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Skills needed
              </h3>
              <div className="flex flex-wrap gap-2">
                {project.lookingFor.map((skill) => (
                  <Badge key={skill} variant="accent">
                    {skill}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {project.owner && (
            <div className="pt-3 border-t border-border-subtle flex items-center justify-between gap-4 flex-wrap">
              <Link
                to={`/u/${project.owner.id}`}
                className="flex items-center gap-3 min-w-0"
              >
                <Avatar
                  src={project.owner.avatar?.url || ''}
                  name={project.owner.name}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {project.owner.name}
                  </p>
                  <p className="text-xs text-muted truncate">
                    Project owner{project.owner.headline ? ` · ${project.owner.headline}` : ''}
                  </p>
                </div>
              </Link>

              <div className="flex items-center gap-2">
                {invite?.kind === 'invite' && invite.status === 'pending' ? (
                  <>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={busy}
                      disabled={project.status !== 'active' || isFull}
                      onClick={() => runAction(() => onAcceptInvite(invite.id))}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Accept invitation</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => runAction(() => onDeclineInvite(invite.id))}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>Decline</span>
                    </Button>
                  </>
                ) : invite?.kind === 'request' && invite.status === 'pending' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={busy}
                    onClick={() => runAction(() => onCancelRequest(invite.id))}
                  >
                    Cancel join request
                  </Button>
                ) : project.visibility === 'public' &&
                  project.status === 'active' &&
                  !isFull ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setJoinOpen(true)}
                  >
                    Request to join
                  </Button>
                ) : isFull ? (
                  <Badge variant="neutral">Team full</Badge>
                ) : null}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <JoinRequestModal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        projectTitle={project.title}
        onSubmit={(msg) => onRequestJoin(msg)}
      />
    </div>
  );
}
