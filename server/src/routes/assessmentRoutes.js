import { Router } from 'express';
import { ASSESSMENT_START_RATE_LIMIT_PER_HOUR } from '../config/assessments.js';
import { createAssessmentController } from '../controllers/assessmentController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createAssessmentLimiter,
  createAssessmentStartLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  attemptIdParamsSchema,
  listAttemptsSchema,
  reportQuestionSchema,
  saveAnswersSchema,
  startAssessmentSchema,
  submitAttemptSchema,
} from '../validators/assessmentValidator.js';

export function createAssessmentRoutes({
  geminiClient,
  assessmentStartRateLimitMax = ASSESSMENT_START_RATE_LIMIT_PER_HOUR,
} = {}) {
  const router = Router();
  const controller = createAssessmentController(geminiClient);
  const startLimiter = createAssessmentStartLimiter(assessmentStartRateLimitMax);
  const moderateLimiter = createAssessmentLimiter(120);

  router.use(protect, requireVerified);

  router.get('/skills', moderateLimiter, controller.getSkills);
  router.post(
    '/start',
    startLimiter,
    validate(startAssessmentSchema),
    controller.start,
  );
  router.get(
    '/attempts',
    moderateLimiter,
    validate(listAttemptsSchema),
    controller.listAttempts,
  );
  router.get(
    '/attempts/:id',
    moderateLimiter,
    validate(attemptIdParamsSchema),
    controller.getAttempt,
  );
  router.put(
    '/attempts/:id/answers',
    moderateLimiter,
    validate(saveAnswersSchema),
    controller.saveAnswers,
  );
  router.post(
    '/attempts/:id/submit',
    moderateLimiter,
    validate(submitAttemptSchema),
    controller.submitAttempt,
  );
  router.post(
    '/questions/:id/report',
    moderateLimiter,
    validate(reportQuestionSchema),
    controller.reportQuestion,
  );

  return router;
}

export default createAssessmentRoutes;
