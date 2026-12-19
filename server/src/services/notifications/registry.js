import {
  NOTIFICATION_BODY_MAX,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_LINK_MAX,
  NOTIFICATION_TITLE_MAX,
} from '../../config/notifications.js';
import { isValidInternalNotificationLink } from '../../models/Notification.js';
import { sanitizeText } from '../../utils/sanitize.js';

function clampPlainText(value, maxLen) {
  return sanitizeText(String(value ?? '')).slice(0, maxLen).trim();
}

export function sanitizeInternalLink(rawLink) {
  if (typeof rawLink !== 'string') {
    throw new Error('Notification link must be a string.');
  }
  const trimmed = rawLink.trim();
  if (!isValidInternalNotificationLink(trimmed) || trimmed.length > NOTIFICATION_LINK_MAX) {
    throw new Error(`Invalid internal notification link: "${trimmed}"`);
  }
  return trimmed;
}

const registry = new Map();

/**
 * Registers a notification type definition cleanly without modifying core service code.
 * Later modules (applications, sessions, admin) call this on startup.
 */
export function registerNotificationType(type, definition) {
  if (!type || typeof type !== 'string') {
    throw new Error('Notification type must be a non-empty string.');
  }
  if (!NOTIFICATION_CATEGORIES.includes(definition?.category)) {
    throw new Error(`Invalid notification category for "${type}".`);
  }
  if (
    typeof definition.buildTitle !== 'function' ||
    typeof definition.buildBody !== 'function' ||
    typeof definition.buildLink !== 'function'
  ) {
    throw new Error(`Notification "${type}" must provide buildTitle, buildBody, and buildLink functions.`);
  }

  registry.set(type, {
    type,
    category: definition.category,
    emailable: Boolean(definition.emailable),
    buildTitle: definition.buildTitle,
    buildBody: definition.buildBody,
    buildLink: definition.buildLink,
    buildEmailSubject:
      typeof definition.buildEmailSubject === 'function'
        ? definition.buildEmailSubject
        : (ctx) => definition.buildTitle(ctx),
    buildCollapseKey:
      typeof definition.buildCollapseKey === 'function'
        ? definition.buildCollapseKey
        : null,
  });
}

export function getNotificationDefinition(type) {
  return registry.get(type) || null;
}

export function listRegisteredNotificationTypes() {
  return Array.from(registry.keys());
}

export function buildNotificationContent(definition, ctx) {
  const title = clampPlainText(definition.buildTitle(ctx), NOTIFICATION_TITLE_MAX);
  const body = clampPlainText(definition.buildBody(ctx), NOTIFICATION_BODY_MAX);
  const link = sanitizeInternalLink(definition.buildLink(ctx));
  const emailSubject = definition.emailable
    ? clampPlainText(definition.buildEmailSubject(ctx), NOTIFICATION_TITLE_MAX)
    : '';
  const collapseKey = definition.buildCollapseKey
    ? clampPlainText(definition.buildCollapseKey(ctx), 120) || undefined
    : undefined;

  if (!title || !body) {
    throw new Error(`Notification "${definition.type}" produced empty title or body.`);
  }

  return {
    title,
    body,
    link,
    emailSubject,
    collapseKey,
  };
}

// --- Built-in Module 8 Types ---

registerNotificationType('connection_request', {
  category: 'connections',
  emailable: true,
  buildTitle: ({ count = 1 }) =>
    count > 1 ? 'New connection requests' : 'New connection request',
  buildBody: ({ actorName, data, count = 1 }) => {
    const who = actorName || 'Someone';
    if (count > 1) {
      const others = count - 1;
      return `${who} and ${others} other ${others === 1 ? 'member' : 'members'} sent you requests.`;
    }
    const reqKind =
      data?.connectionType === 'mentorship'
        ? 'mentorship'
        : 'peer connection';
    return `${who} sent you a ${reqKind} request.`;
  },
  buildLink: () => '/network?tab=requests',
  buildEmailSubject: ({ actorName, count = 1 }) =>
    count > 1
      ? 'You have new connection requests on SkillSync'
      : `${actorName || 'Someone'} sent you a request on SkillSync`,
  buildCollapseKey: () => 'connection_request',
});

registerNotificationType('connection_accepted', {
  category: 'connections',
  emailable: true,
  buildTitle: () => 'Connection accepted',
  buildBody: ({ actorName, data }) => {
    const who = actorName || 'Your match';
    const reqKind =
      data?.connectionType === 'mentorship'
        ? 'mentorship'
        : 'peer connection';
    return `${who} accepted your ${reqKind} request.`;
  },
  buildLink: ({ actorId }) => (actorId ? `/u/${actorId}` : '/network?tab=connections'),
  buildEmailSubject: ({ actorName }) =>
    `${actorName || 'Someone'} accepted your request on SkillSync`,
});

registerNotificationType('skill_verified', {
  category: 'learning',
  emailable: true,
  buildTitle: () => 'Skill verified',
  buildBody: ({ data }) => {
    const skill = data?.skillName || 'your skill';
    const level = data?.level ? `${data.level} ` : '';
    return `You passed the ${level}${skill} assessment.`;
  },
  buildLink: () => '/profile?tab=skills',
  buildEmailSubject: ({ data }) =>
    `Skill verified: ${data?.skillName || 'SkillSync Assessment'}`,
});

registerNotificationType('roadmap_completed', {
  category: 'learning',
  emailable: true,
  buildTitle: () => 'Roadmap completed',
  buildBody: ({ data }) => {
    const title = data?.title || 'your learning roadmap';
    return `You completed all steps in "${title}".`;
  },
  buildLink: ({ data }) =>
    data?.roadmapId ? `/roadmaps/${data.roadmapId}` : '/roadmaps',
  buildEmailSubject: ({ data }) =>
    `Roadmap completed: ${data?.title || 'SkillSync'}`,
});

registerNotificationType('room_member_removed', {
  category: 'system',
  emailable: false,
  buildTitle: () => 'Removed from study room',
  buildBody: ({ data }) => {
    const roomName = data?.roomName || 'a study room';
    return `You were removed from "${roomName}".`;
  },
  buildLink: () => '/chat',
});

// --- Module 9 Project Notification Types ---

registerNotificationType('project_invite', {
  category: 'connections',
  emailable: true,
  buildTitle: () => 'Project invitation',
  buildBody: ({ actorName, data }) => {
    const who = actorName || 'Someone';
    const title = data?.projectTitle || 'a team project';
    return `${who} invited you to join "${title}".`;
  },
  buildLink: () => '/projects?tab=invitations',
  buildEmailSubject: ({ actorName, data }) =>
    `${actorName || 'Someone'} invited you to "${data?.projectTitle || 'a project'}" on SkillSync`,
});

registerNotificationType('project_join_request', {
  category: 'connections',
  emailable: true,
  buildTitle: () => 'Project join request',
  buildBody: ({ actorName, data }) => {
    const who = actorName || 'Someone';
    const title = data?.projectTitle || 'your project';
    return `${who} requested to join "${title}".`;
  },
  buildLink: ({ data }) =>
    data?.projectId ? `/projects/${data.projectId}?tab=members` : '/projects',
  buildEmailSubject: ({ actorName, data }) =>
    `${actorName || 'Someone'} requested to join "${data?.projectTitle || 'your project'}" on SkillSync`,
});

registerNotificationType('project_request_accepted', {
  category: 'connections',
  emailable: true,
  buildTitle: () => 'Joined project team',
  buildBody: ({ data }) => {
    const title = data?.projectTitle || 'the project';
    return `You are now a member of "${title}".`;
  },
  buildLink: ({ data }) =>
    data?.projectId ? `/projects/${data.projectId}` : '/projects',
  buildEmailSubject: ({ data }) =>
    `You joined "${data?.projectTitle || 'a project'}" on SkillSync`,
});

registerNotificationType('project_task_assigned', {
  category: 'connections',
  emailable: true,
  buildTitle: () => 'Task assigned to you',
  buildBody: ({ actorName, data }) => {
    const who = actorName || 'A teammate';
    const taskTitle = data?.taskTitle || 'a task';
    const projectTitle = data?.projectTitle ? ` in "${data.projectTitle}"` : '';
    return `${who} assigned "${taskTitle}" to you${projectTitle}.`;
  },
  buildLink: ({ data }) =>
    data?.projectId
      ? `/projects/${data.projectId}${data?.taskNumber ? `?task=${data.taskNumber}` : ''}`
      : '/projects',
  buildEmailSubject: ({ data }) =>
    `Task assigned: ${data?.taskTitle || 'New task'} on SkillSync`,
});

registerNotificationType('project_member_removed', {
  category: 'connections',
  emailable: false,
  buildTitle: () => 'Removed from project',
  buildBody: ({ data }) => {
    const title = data?.projectTitle || 'a project';
    return `You were removed from "${title}".`;
  },
  buildLink: () => '/projects',
});

// --- Module 12 Opportunity & Application Notification Types ---

const APPLICATION_STATUS_DISPLAY = {
  submitted: 'Submitted',
  under_review: 'Under review',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  offered: 'Offered',
  rejected: 'Not selected',
  withdrawn: 'Withdrawn',
};

registerNotificationType('opportunity_application_received', {
  category: 'applications',
  emailable: true,
  buildTitle: ({ count = 1 }) =>
    count > 1 ? `${count} new applicants` : 'New applicant',
  buildBody: ({ actorName, data, count = 1 }) => {
    const title = data?.opportunityTitle || 'your opportunity';
    if (count > 1) {
      return `${count} new applicants for "${title}".`;
    }
    const who = actorName || 'A learner';
    return `${who} applied to "${title}".`;
  },
  buildLink: ({ data }) =>
    data?.opportunityId
      ? `/opportunities/manage/${data.opportunityId}`
      : '/opportunities?tab=mine',
  buildEmailSubject: ({ data, count = 1 }) =>
    count > 1
      ? `${count} new applicants for "${data?.opportunityTitle || 'your opportunity'}"`
      : `New applicant for "${data?.opportunityTitle || 'your opportunity'}"`,
  buildCollapseKey: ({ data }) =>
    data?.opportunityId ? `opp_app:${data.opportunityId}` : 'opp_app',
});

registerNotificationType('application_status_changed', {
  category: 'applications',
  emailable: true,
  buildTitle: () => 'Application status updated',
  buildBody: ({ data }) => {
    const title = data?.opportunityTitle || 'an opportunity';
    const label =
      APPLICATION_STATUS_DISPLAY[data?.status] || data?.status || 'updated';
    return `Your application for "${title}" moved to ${label}.`;
  },
  buildLink: () => '/applications?tab=opportunities',
  buildEmailSubject: ({ data }) =>
    `Application update: ${data?.opportunityTitle || 'SkillSync opportunity'}`,
});

registerNotificationType('opportunity_closed', {
  category: 'applications',
  emailable: false,
  buildTitle: () => 'Opportunity closed',
  buildBody: ({ data }) => {
    const title = data?.opportunityTitle || 'An opportunity you applied to';
    return `"${title}" is no longer accepting applications.`;
  },
  buildLink: () => '/applications?tab=opportunities',
});

// --- Module 13 Session Notification Types ---

registerNotificationType('session_requested', {
  category: 'sessions',
  emailable: true,
  buildTitle: () => 'New session request',
  buildBody: ({ actorName, data }) => {
    const who = actorName || 'A learner';
    const topic = data?.topic ? `"${data.topic}"` : 'a mentorship session';
    const when = data?.formattedTime ? ` on ${data.formattedTime}` : '';
    return `${who} requested ${topic}${when}.`;
  },
  buildLink: () => '/sessions?tab=requests',
  buildEmailSubject: ({ actorName, data }) =>
    `Session request from ${actorName || 'a learner'}: ${data?.topic || 'Mentorship'}`,
});

registerNotificationType('session_confirmed', {
  category: 'sessions',
  emailable: true,
  buildTitle: () => 'Session confirmed',
  buildBody: ({ actorName, data }) => {
    const who = actorName || 'Your mentor';
    const topic = data?.topic ? `"${data.topic}"` : 'your session';
    const when = data?.formattedTime ? ` for ${data.formattedTime}` : '';
    return `${who} confirmed ${topic}${when}.`;
  },
  buildLink: () => '/sessions?tab=upcoming',
  buildEmailSubject: ({ data }) =>
    `Session confirmed: ${data?.topic || 'Mentorship session'}`,
});

registerNotificationType('session_declined', {
  category: 'sessions',
  emailable: true,
  buildTitle: () => 'Session request declined',
  buildBody: ({ actorName, data }) => {
    const topic = data?.topic ? `"${data.topic}"` : 'Your session request';
    if (data?.reason === 'expired') {
      return `Request for ${topic} expired before confirmation.`;
    }
    const who = actorName || 'The mentor';
    return `${who} declined ${topic}.`;
  },
  buildLink: () => '/sessions?tab=past',
  buildEmailSubject: ({ data }) =>
    `Session request declined: ${data?.topic || 'Mentorship session'}`,
});

registerNotificationType('session_cancelled', {
  category: 'sessions',
  emailable: true,
  buildTitle: () => 'Session cancelled',
  buildBody: ({ actorName, data }) => {
    const topic = data?.topic ? `"${data.topic}"` : 'Your session';
    if (data?.reason === 'connection ended') {
      return `Session ${topic} was cancelled because the mentorship connection ended.`;
    }
    if (data?.reason === 'account suspended') {
      return `Session ${topic} was cancelled because the other account is unavailable.`;
    }
    const who = actorName || 'The other participant';
    return `${who} cancelled ${topic}.`;
  },
  buildLink: () => '/sessions?tab=past',
  buildEmailSubject: ({ data }) =>
    `Session cancelled: ${data?.topic || 'Mentorship session'}`,
});

registerNotificationType('session_reminder_24h', {
  category: 'sessions',
  emailable: true,
  buildTitle: () => 'Session tomorrow',
  buildBody: ({ data }) => {
    const topic = data?.topic || 'Mentorship session';
    const when = data?.formattedTime ? ` (${data.formattedTime})` : '';
    return `Reminder: "${topic}" starts in about 24 hours${when}.`;
  },
  buildLink: () => '/sessions?tab=upcoming',
  buildEmailSubject: ({ data }) =>
    `Reminder (24h): ${data?.topic || 'Mentorship session'}`,
});

registerNotificationType('session_reminder_1h', {
  category: 'sessions',
  emailable: true,
  buildTitle: () => 'Session in 1 hour',
  buildBody: ({ data }) => {
    const topic = data?.topic || 'Mentorship session';
    const when = data?.formattedTime ? ` (${data.formattedTime})` : '';
    return `Reminder: "${topic}" starts in about 1 hour${when}.`;
  },
  buildLink: () => '/sessions?tab=upcoming',
  buildEmailSubject: ({ data }) =>
    `Starting soon (1h): ${data?.topic || 'Mentorship session'}`,
});

registerNotificationType('session_completed', {
  category: 'sessions',
  emailable: false,
  buildTitle: () => 'Session completed',
  buildBody: ({ actorName, data }) => {
    const who = actorName || 'Your mentor';
    const topic = data?.topic ? `"${data.topic}"` : 'your session';
    return `${who} marked ${topic} as completed.`;
  },
  buildLink: () => '/sessions?tab=past',
});

