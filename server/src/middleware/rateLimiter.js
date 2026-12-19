import rateLimit from 'express-rate-limit';

const LIGHTWEIGHT_COUNT_PATHS = new Set([
  '/notifications/unread-count',
  '/connections/counts',
  '/chat/unread-summary',
]);

export function isLightweightCountRequest(req) {
  if (req.method !== 'GET') return false;
  const cleanPath = (req.path || '').replace(/\/+$/, '');
  return LIGHTWEIGHT_COUNT_PATHS.has(cleanPath);
}

export function createGeneralLimiter(maxRequests = 300) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    skip: isLightweightCountRequest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests, please try again later.',
        },
      });
    },
  });
}

export const generalLimiter = createGeneralLimiter(300);

export function createAuthLimiter(maxRequests = 10) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many authentication attempts, please try again later.',
        },
      });
    },
  });
}

export function createAvatarUploadLimiter(maxRequests = 10) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many avatar uploads. Please try again in an hour.',
        },
      });
    },
  });
}

export function createSkillSuggestLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many skill search requests. Please slow down.',
        },
      });
    },
  });
}

export function createAssessmentStartLimiter(maxRequests = 10) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many assessment starts. Please try again later.',
        },
      });
    },
  });
}

export function createAssessmentLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many assessment requests. Please slow down.',
        },
      });
    },
  });
}

export function createRoadmapHourlyLimiter(maxRequests = 5) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message:
            'Hourly roadmap generation limit reached (5 per hour). Please try again later.',
        },
      });
    },
  });
}

export function createRoadmapDailyLimiter(maxRequests = 10) {
  return rateLimit({
    windowMs: 24 * 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message:
            'Daily roadmap generation limit reached (10 per day). Please try again tomorrow.',
        },
      });
    },
  });
}

export function createRoadmapReadLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many roadmap requests. Please slow down.',
        },
      });
    },
  });
}

export function createConnectionCreateLimiter(maxRequests = 30) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many connection requests sent. Please try again later.',
        },
      });
    },
  });
}

export function createNetworkReadLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many network requests. Please slow down.',
        },
      });
    },
  });
}

export function createChatReadLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many chat requests. Please slow down.',
        },
      });
    },
  });
}

export function createRoomCodeJoinLimiter(maxRequests = 10) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many room invite code attempts. Please try again in an hour.',
        },
      });
    },
  });
}

export function createNotificationReadLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many notification requests. Please slow down.',
        },
      });
    },
  });
}

export function createUnsubscribeLimiter(maxRequests = 30) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many unsubscribe attempts. Please try again later.',
        },
      });
    },
  });
}

export function createProjectReadLimiter(maxRequests = 240) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many project requests. Please slow down.',
        },
      });
    },
  });
}

export function createProjectDailyLimiter(maxRequests = 5) {
  return rateLimit({
    windowMs: 24 * 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message:
            'Daily project creation limit reached (5 per day). Please try again tomorrow.',
        },
      });
    },
  });
}

export function createCountPollLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many status refresh requests. Please slow down.',
        },
      });
    },
  });
}

export function createResumeUploadHourlyLimiter(maxRequests = 5) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message:
            'Hourly resume upload limit reached (5 per hour). Please try again later.',
        },
      });
    },
  });
}

export function createResumeUploadDailyLimiter(maxRequests = 15) {
  return rateLimit({
    windowMs: 24 * 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message:
            'Daily resume upload limit reached (15 per day). Please try again tomorrow.',
        },
      });
    },
  });
}

export function createResumeReadLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many resume requests. Please slow down.',
        },
      });
    },
  });
}

export function createJobSearchLimiter(maxRequests = 30) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message:
            'Hourly job search limit reached (30 per hour). Please try again later.',
        },
      });
    },
  });
}

export function createJobReadLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many job requests. Please slow down.',
        },
      });
    },
  });
}

export function createOpportunityReadLimiter(maxRequests = 180) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many opportunity requests. Please slow down.',
        },
      });
    },
  });
}

export function createOpportunityWriteLimiter(maxRequests = 30) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many opportunity actions. Please try again later.',
        },
      });
    },
  });
}

export function createApplicationWriteLimiter(maxRequests = 60) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many application updates. Please try again later.',
        },
      });
    },
  });
}

export function createSessionReadLimiter(maxRequests = 180) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many session requests. Please slow down.',
        },
      });
    },
  });
}

export function createSessionWriteLimiter(maxRequests = 40) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many session actions. Please try again later.',
        },
      });
    },
  });
}

export function createSearchLimiter(maxRequests = 60) {
  return rateLimit({
    windowMs: 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many search requests. Please wait a moment.',
        },
      });
    },
  });
}

export function createAdminLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many admin requests. Please slow down.',
        },
      });
    },
  });
}

export function createDocsLimiter(maxRequests = 60) {
  return rateLimit({
    windowMs: 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many API documentation requests. Please slow down.',
        },
      });
    },
  });
}

export function createDashboardSummaryLimiter(maxRequests = 30) {
  return rateLimit({
    windowMs: 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || 'unauthenticated',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many dashboard refresh requests. Please wait a moment.',
        },
      });
    },
  });
}

export default generalLimiter;
