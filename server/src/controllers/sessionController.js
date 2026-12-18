import * as sessionService from '../services/sessionService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createSessionController(service = sessionService) {
  return {
    getSummary: asyncHandler(async (req, res) => {
      const data = await service.getSessionSummary(req.user);
      return sendSuccess(res, data);
    }),

    getBookableMentors: asyncHandler(async (req, res) => {
      const data = await service.getBookableMentorIdsForLearner(req.user);
      return sendSuccess(res, data);
    }),

    getMentorSlots: asyncHandler(async (req, res) => {
      const data = await service.getAvailableSlots(
        req.user,
        req.params.mentorId,
        req.query,
      );
      return sendSuccess(res, data);
    }),

    book: asyncHandler(async (req, res) => {
      const data = await service.bookSession(req.user, req.body);
      return sendSuccess(res, data, 201);
    }),

    list: asyncHandler(async (req, res) => {
      const data = await service.listSessions(req.user, req.query);
      return sendSuccess(res, data);
    }),

    getById: asyncHandler(async (req, res) => {
      const data = await service.getSessionById(req.user, req.params.id);
      return sendSuccess(res, data);
    }),

    getIcs: asyncHandler(async (req, res) => {
      const { filename, content } = await service.getSessionIcs(
        req.user,
        req.params.id,
      );
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filename}"`,
      );
      return res.status(200).send(content);
    }),

    confirm: asyncHandler(async (req, res) => {
      const data = await service.confirmSession(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),

    decline: asyncHandler(async (req, res) => {
      const data = await service.declineSession(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),

    cancel: asyncHandler(async (req, res) => {
      const data = await service.cancelSession(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),

    complete: asyncHandler(async (req, res) => {
      const data = await service.completeSession(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),

    markNoShow: asyncHandler(async (req, res) => {
      const data = await service.markNoShow(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),
  };
}

export default createSessionController();
