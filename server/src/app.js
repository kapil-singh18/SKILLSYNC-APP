import compression from 'compression';
import cors from 'cors';
import express from 'express';
import mongoSanitize from 'express-mongo-sanitize';
import helmet from 'helmet';
import hpp from 'hpp';
import config from './config/env.js';
import errorHandler from './middleware/errorHandler.js';
import notFound from './middleware/notFound.js';
import { createGeneralLimiter, generalLimiter } from './middleware/rateLimiter.js';
import requestLogger from './middleware/requestLogger.js';
import { createApiRouter } from './routes/index.js';

export function createApp({
  emailService,
  uploadService,
  geminiClient,
  adzunaClient,
  authRateLimitMax,
  avatarRateLimitMax,
  assessmentStartRateLimitMax,
  roadmapHourlyRateLimitMax,
  roadmapDailyRateLimitMax,
  connectionCreateRateLimitMax,
  roomCodeJoinRateLimitMax,
  unsubscribeRateLimitMax,
  projectDailyRateLimitMax,
  generalRateLimitMax,
  countPollRateLimitMax,
  resumeUploadHourlyRateLimitMax,
  resumeUploadDailyRateLimitMax,
  resumeParseOptions,
  resumeAnalysisTimeoutMs,
  jobSearchRateLimitMax,
  jobDailyQuotaLimit,
  opportunityReadRateLimitMax,
  opportunityWriteRateLimitMax,
  applicationWriteRateLimitMax,
  sessionReadRateLimitMax,
  sessionWriteRateLimitMax,
  searchRateLimitMax,
  searchTypeTimeoutMs,
  searchTypeRunners,
  adminRateLimitMax,
  auditWriter,
  requestLoggerMiddleware,
} = {}) {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());

  app.use(
    cors({
      origin: config.CLIENT_URL,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    }),
  );

  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(mongoSanitize());
  app.use(hpp());
  app.use(requestLoggerMiddleware || requestLogger);

  const apiGeneralLimiter =
    typeof generalRateLimitMax === 'number'
      ? createGeneralLimiter(generalRateLimitMax)
      : generalLimiter;

  app.use(
    '/api',
    apiGeneralLimiter,
    createApiRouter({
      emailService,
      uploadService,
      geminiClient,
      adzunaClient,
      authRateLimitMax,
      avatarRateLimitMax,
      assessmentStartRateLimitMax,
      roadmapHourlyRateLimitMax,
      roadmapDailyRateLimitMax,
      connectionCreateRateLimitMax,
      roomCodeJoinRateLimitMax,
      unsubscribeRateLimitMax,
      projectDailyRateLimitMax,
      countPollRateLimitMax,
      resumeUploadHourlyRateLimitMax,
      resumeUploadDailyRateLimitMax,
      resumeParseOptions,
      resumeAnalysisTimeoutMs,
      jobSearchRateLimitMax,
      jobDailyQuotaLimit,
      opportunityReadRateLimitMax,
      opportunityWriteRateLimitMax,
      applicationWriteRateLimitMax,
      sessionReadRateLimitMax,
      sessionWriteRateLimitMax,
      searchRateLimitMax,
      searchTypeTimeoutMs,
      searchTypeRunners,
      adminRateLimitMax,
      auditWriter,
    }),
  );

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
