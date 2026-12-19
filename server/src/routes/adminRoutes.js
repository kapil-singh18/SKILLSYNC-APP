import { Router } from 'express';
import { createAdminController } from '../controllers/adminController.js';
import { requireAdminOrNotFound } from '../middleware/adminAuth.js';
import { createAdminLimiter } from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  adminListAuditSchema,
  adminListOpportunitiesSchema,
  adminListReportsSchema,
  adminListUsersSchema,
  adminMentorStatusSchema,
  adminModerateOpportunitySchema,
  adminReasonActionSchema,
  adminReportOpportunityParamSchema,
  adminUserIdParamSchema,
} from '../validators/adminValidator.js';

export default function createAdminRoutes({
  emailService,
  adminRateLimitMax,
  auditWriter,
} = {}) {
  const router = Router();
  const controller = createAdminController({ emailService, auditWriter });
  const adminLimiter = createAdminLimiter(adminRateLimitMax);

  router.use(requireAdminOrNotFound, adminLimiter);

  router.get('/overview', controller.overview);

  router.get(
    '/users',
    validate(adminListUsersSchema),
    controller.listUsers,
  );
  router.get(
    '/users/:id',
    validate(adminUserIdParamSchema),
    controller.getUserDetail,
  );
  router.post(
    '/users/:id/suspend',
    validate(adminReasonActionSchema),
    controller.suspendUser,
  );
  router.post(
    '/users/:id/reactivate',
    validate(adminReasonActionSchema),
    controller.reactivateUser,
  );
  router.post(
    '/users/:id/revoke-sessions',
    validate(adminReasonActionSchema),
    controller.revokeSessions,
  );
  router.post(
    '/users/:id/mentor-status',
    validate(adminMentorStatusSchema),
    controller.disableMentorStatus,
  );

  router.get(
    '/reports',
    validate(adminListReportsSchema),
    controller.listReports,
  );
  router.get(
    '/reports/:opportunityId',
    validate(adminReportOpportunityParamSchema),
    controller.getReportDetail,
  );
  router.post(
    '/opportunities/:id/moderate',
    validate(adminModerateOpportunitySchema),
    controller.moderateOpportunity,
  );
  router.get(
    '/opportunities',
    validate(adminListOpportunitiesSchema),
    controller.listOpportunities,
  );

  router.get(
    '/audit',
    validate(adminListAuditSchema),
    controller.listAudit,
  );

  return router;
}
