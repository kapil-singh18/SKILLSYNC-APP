import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Ban,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  GraduationCap,
  MapPin,
  MessageSquare,
  MoreVertical,
  Pencil,
  ShieldOff,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { ConnectModal } from '../components/network/ConnectModal';
import { AvailabilityGrid } from '../components/profile';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dropdown,
  EmptyState,
  IconButton,
  Modal,
  Skeleton,
  SkeletonText,
} from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useConnectionStore } from '../store/connectionStore';
import { useProfileStore } from '../store/profileStore';

function formatMemberSince(dateStr) {
  if (!dateStr) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      year: 'numeric',
    }).format(new Date(dateStr));
  } catch {
    return '';
  }
}

export default function PublicProfilePage() {
  const { id } = useParams();
  const authUser = useAuthStore((s) => s.user);
  const publicProfile = useProfileStore((s) => s.publicProfile);
  const publicStatus = useProfileStore((s) => s.publicStatus);
  const fetchPublicProfile = useProfileStore((s) => s.fetchPublicProfile);

  const relationship = useConnectionStore((s) =>
    id ? s.statusByUser[id] : undefined,
  );
  const fetchStatus = useConnectionStore((s) => s.fetchStatus);
  const accept = useConnectionStore((s) => s.accept);
  const decline = useConnectionStore((s) => s.decline);
  const cancel = useConnectionStore((s) => s.cancel);
  const block = useConnectionStore((s) => s.block);
  const unblock = useConnectionStore((s) => s.unblock);

  const [connectModalType, setConnectModalType] = useState(null);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (id) {
      fetchPublicProfile(id).catch(() => {});
    }
  }, [id, fetchPublicProfile]);

  useEffect(() => {
    if (id && authUser?.id && id !== authUser.id) {
      fetchStatus(id).catch(() => {});
    }
  }, [id, authUser?.id, fetchStatus]);

  if (publicStatus === 'loading' || publicStatus === 'idle') {
    return (
      <div className="mx-auto max-w-4xl flex flex-col gap-6">
        <Card>
          <CardContent className="py-8 flex flex-col gap-6">
            <div className="flex items-center gap-4">
              <Skeleton className="h-16 w-16 rounded-full" />
              <div className="flex flex-col gap-2 flex-1">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-4 w-72" />
              </div>
            </div>
            <SkeletonText lines={4} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (publicStatus === 'error' || !publicProfile) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <EmptyState
          icon={<UserX className="h-6 w-6" />}
          title="Profile not found"
          description="This profile does not exist or is currently private."
          action={
            <Link to="/dashboard">
              <Button variant="secondary">Back to dashboard</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const profile = publicProfile.profile || {};
  const education = profile.education || {};
  const links = profile.links || {};
  const skills = Array.isArray(profile.skills) ? profile.skills : [];
  const interests = Array.isArray(profile.interests) ? profile.interests : [];
  const learningGoals = Array.isArray(profile.learningGoals)
    ? profile.learningGoals
    : [];
  const availability = Array.isArray(profile.availability)
    ? profile.availability
    : [];
  const isOwner = authUser?.id === publicProfile.id;
  const memberSince = formatMemberSince(publicProfile.createdAt);
  const isAcceptingMentor =
    publicProfile.role === 'mentor' &&
    profile.mentor?.acceptingMentees === true;

  const relStatus = relationship?.status || 'none';
  const relConnId = relationship?.connectionId;
  const canBookSession = Boolean(
    authUser?.role === 'learner' &&
      relStatus === 'connected' &&
      relationship?.type === 'mentorship' &&
      isAcceptingMentor &&
      profile.mentor?.bookingsOpen === true,
  );

  const runAction = async (fn) => {
    setActionBusy(true);
    try {
      await fn();
      await fetchStatus(publicProfile.id).catch(() => {});
    } finally {
      setActionBusy(false);
    }
  };

  const externalLinks = [
    links.github ? { label: 'GitHub', href: links.github } : null,
    links.linkedin ? { label: 'LinkedIn', href: links.linkedin } : null,
    links.portfolio ? { label: 'Portfolio', href: links.portfolio } : null,
  ].filter(Boolean);

  const hasEducation = Boolean(
    education.institution || education.fieldOfStudy || education.graduationYear,
  );

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-6">
      <Card variant="raised">
        <CardContent className="py-6 flex flex-col sm:flex-row sm:items-start justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
            <Avatar
              src={profile.avatar?.url || ''}
              name={publicProfile.name}
              size="xl"
            />
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
                  {publicProfile.name}
                </h1>
                <Badge variant="accent" className="capitalize">
                  {publicProfile.role}
                </Badge>
              </div>

              {profile.headline && (
                <p className="text-sm sm:text-base text-foreground">
                  {profile.headline}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted pt-1">
                {profile.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{profile.location}</span>
                  </span>
                )}
                {profile.timezone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{profile.timezone}</span>
                  </span>
                )}
                {memberSince && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Member since {memberSince}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {isOwner ? (
            <Link to="/profile" className="shrink-0">
              <Button type="button" variant="secondary" size="sm">
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Edit profile</span>
              </Button>
            </Link>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {relStatus === 'connected' && (
                <>
                  <Badge variant="success">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Connected</span>
                  </Badge>
                  {canBookSession && (
                    <Link to={`/sessions/book/${publicProfile.id}`}>
                      <Button type="button" variant="secondary" size="sm">
                        <CalendarClock className="h-4 w-4" aria-hidden="true" />
                        <span>Book a session</span>
                      </Button>
                    </Link>
                  )}
                  <Link to={`/chat?user=${publicProfile.id}`}>
                    <Button type="button" variant="primary" size="sm">
                      <MessageSquare className="h-4 w-4" aria-hidden="true" />
                      <span>Message</span>
                    </Button>
                  </Link>
                </>
              )}

              {relStatus === 'pending_sent' && (
                <>
                  <Badge variant="neutral">Request sent</Badge>
                  {relConnId && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={actionBusy}
                      onClick={() => runAction(() => cancel(relConnId))}
                    >
                      Cancel
                    </Button>
                  )}
                </>
              )}

              {relStatus === 'pending_received' && relConnId && (
                <>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={actionBusy}
                    onClick={() => runAction(() => accept(relConnId))}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Accept</span>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={actionBusy}
                    onClick={() => runAction(() => decline(relConnId))}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>Decline</span>
                  </Button>
                </>
              )}

              {relStatus === 'blocked_by_me' && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={actionBusy}
                  onClick={() => runAction(() => unblock(publicProfile.id))}
                >
                  <ShieldOff className="h-4 w-4" aria-hidden="true" />
                  <span>Unblock</span>
                </Button>
              )}

              {relStatus === 'none' && (
                <>
                  {isAcceptingMentor ? (
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => setConnectModalType('mentorship')}
                      >
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        <span>Request mentorship</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setConnectModalType('peer')}
                      >
                        Connect
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setConnectModalType('peer')}
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Connect</span>
                    </Button>
                  )}
                </>
              )}

              {relStatus !== 'blocked_by_me' && (
                <Dropdown
                  align="right"
                  trigger={
                    <IconButton aria-label="Profile options" size="sm">
                      <MoreVertical className="h-4 w-4" aria-hidden="true" />
                    </IconButton>
                  }
                  items={[
                    {
                      id: 'block',
                      label: 'Block user',
                      icon: <Ban className="h-4 w-4" />,
                      danger: true,
                      onClick: () => setBlockModalOpen(true),
                    },
                  ]}
                />
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {!isOwner && (
        <>
          <ConnectModal
            open={Boolean(connectModalType)}
            onClose={() => setConnectModalType(null)}
            targetUser={{
              id: publicProfile.id,
              name: publicProfile.name,
              role: publicProfile.role,
              headline: profile.headline || '',
              avatar: profile.avatar || { url: '' },
            }}
            type={connectModalType || 'peer'}
          />

          <Modal
            open={blockModalOpen}
            onClose={() => !actionBusy && setBlockModalOpen(false)}
            title={`Block ${publicProfile.name}?`}
            description="Blocking hides your profile from this user and cancels any pending requests or active connections."
            footer={
              <>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={actionBusy}
                  onClick={() => setBlockModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  loading={actionBusy}
                  onClick={async () => {
                    await runAction(() => block(publicProfile.id));
                    setBlockModalOpen(false);
                  }}
                >
                  Block user
                </Button>
              </>
            }
          >
            <p className="text-sm text-muted leading-relaxed">
              You can unblock {publicProfile.name} anytime from Network &gt; Connections.
            </p>
          </Modal>
        </>
      )}

      {publicProfile.role === 'mentor' && profile.mentor && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Mentoring</CardTitle>
              <Badge
                variant={profile.mentor.acceptingMentees ? 'success' : 'neutral'}
              >
                {profile.mentor.acceptingMentees
                  ? 'Accepting mentees'
                  : 'Not currently accepting mentees'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pb-6">
            {profile.mentor.yearsOfExperience !== null &&
              profile.mentor.yearsOfExperience !== undefined && (
                <p className="text-sm text-muted">
                  <span className="font-medium text-foreground">
                    {profile.mentor.yearsOfExperience}
                  </span>{' '}
                  year{profile.mentor.yearsOfExperience === 1 ? '' : 's'} of experience
                </p>
              )}

            {profile.mentor.statement && (
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                {profile.mentor.statement}
              </p>
            )}

            {Array.isArray(profile.mentor.expertise) &&
              profile.mentor.expertise.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {profile.mentor.expertise.map((topic) => (
                    <Badge key={topic} variant="accent">
                      {topic}
                    </Badge>
                  ))}
                </div>
              )}
          </CardContent>
        </Card>
      )}

      {(profile.bio || hasEducation || externalLinks.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5 pb-6">
            {profile.bio && (
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                {profile.bio}
              </p>
            )}

            {hasEducation && (
              <div className="flex items-start gap-2.5 text-sm text-muted">
                <GraduationCap className="h-4 w-4 mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
                <div>
                  {education.institution && (
                    <span className="font-medium text-foreground">
                      {education.institution}
                    </span>
                  )}
                  {education.fieldOfStudy && (
                    <span>
                      {education.institution ? ' · ' : ''}
                      {education.fieldOfStudy}
                    </span>
                  )}
                  {education.graduationYear && (
                    <span> ({education.graduationYear})</span>
                  )}
                </div>
              </div>
            )}

            {externalLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {externalLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border border-border bg-surface-raised text-sm font-medium text-foreground hover:border-accent transition-colors"
                  >
                    <span>{link.label}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {skills.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Skills</CardTitle>
          </CardHeader>
          <CardContent className="pb-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {skills.map((skill) => (
                <div
                  key={skill.key || skill.name}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface-raised px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-foreground truncate">
                      {skill.name}
                    </span>
                    {skill.verified && (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Verified by assessment</span>
                      </Badge>
                    )}
                  </div>
                  <Badge variant="neutral" className="capitalize">
                    {skill.level}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {(interests.length > 0 || learningGoals.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {interests.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Interests</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2 pb-6">
                {interests.map((item) => (
                  <Badge key={item} variant="neutral">
                    {item}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          )}

          {learningGoals.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Learning goals</CardTitle>
              </CardHeader>
              <CardContent className="pb-6">
                <ul className="flex flex-col gap-2 text-sm text-foreground">
                  {learningGoals.map((goal) => (
                    <li key={goal} className="flex items-start gap-2">
                      <span className="text-accent-text font-semibold" aria-hidden="true">
                        •
                      </span>
                      <span>{goal}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {availability.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Availability</CardTitle>
          </CardHeader>
          <CardContent className="pb-6">
            <AvailabilityGrid value={availability} readOnly />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
