import {
  disableMentorStatus,
  getAdminOverview,
  getAdminUserDetail,
  getReportDetailForOpportunity,
  listAdminOpportunities,
  listAdminUsers,
  listAuditLogs,
  listReportedOpportunities,
  moderateOpportunity,
  reactivateUser,
  revokeUserSessions,
  suspendUser,
} from '../services/adminService.js';
import defaultEmailService from '../services/email/emailService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createAdminController({
  emailService = defaultEmailService,
  auditWriter,
} = {}) {
  return {
    overview: asyncHandler(async (_req, res) => {
      const data = await getAdminOverview();
      return sendSuccess(res, data);
    }),

    listUsers: asyncHandler(async (req, res) => {
      const data = await listAdminUsers(req.query);
      return sendSuccess(res, data);
    }),

    getUserDetail: asyncHandler(async (req, res) => {
      const data = await getAdminUserDetail(req.params.id);
      return sendSuccess(res, data);
    }),

    suspendUser: asyncHandler(async (req, res) => {
      const data = await suspendUser(
        req.user,
        req.params.id,
        { reason: req.body.reason },
        { emailService, auditWriter },
      );
      return sendSuccess(res, data);
    }),

    reactivateUser: asyncHandler(async (req, res) => {
      const data = await reactivateUser(
        req.user,
        req.params.id,
        { reason: req.body.reason },
        { auditWriter },
      );
      return sendSuccess(res, data);
    }),

    revokeSessions: asyncHandler(async (req, res) => {
      const data = await revokeUserSessions(
        req.user,
        req.params.id,
        { reason: req.body.reason },
        { auditWriter },
      );
      return sendSuccess(res, data);
    }),

    disableMentorStatus: asyncHandler(async (req, res) => {
      const data = await disableMentorStatus(
        req.user,
        req.params.id,
        { reason: req.body.reason },
        { auditWriter },
      );
      return sendSuccess(res, data);
    }),

    listReports: asyncHandler(async (req, res) => {
      const data = await listReportedOpportunities(req.query);
      return sendSuccess(res, data);
    }),

    getReportDetail: asyncHandler(async (req, res) => {
      const data = await getReportDetailForOpportunity(req.params.opportunityId);
      return sendSuccess(res, data);
    }),

    moderateOpportunity: asyncHandler(async (req, res) => {
      const data = await moderateOpportunity(
        req.user,
        req.params.id,
        req.body,
        { auditWriter },
      );
      return sendSuccess(res, data);
    }),

    listOpportunities: asyncHandler(async (req, res) => {
      const data = await listAdminOpportunities(req.query);
      return sendSuccess(res, data);
    }),

    listAudit: asyncHandler(async (req, res) => {
      const data = await listAuditLogs(req.query);
      return sendSuccess(res, data);
    }),
  };
}
