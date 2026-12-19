import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import mongoSanitize from 'express-mongo-sanitize';
import helmet from 'helmet';
import hpp from 'hpp';
import swaggerUi from 'swagger-ui-express';
import config from './config/env.js';
import errorHandler from './middleware/errorHandler.js';
import notFound from './middleware/notFound.js';
import {
  createDocsLimiter,
  createGeneralLimiter,
  generalLimiter,
} from './middleware/rateLimiter.js';
import requestLogger from './middleware/requestLogger.js';
import { createRequestTimeout } from './middleware/requestTimeout.js';
import { createApiRouter } from './routes/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_OPENAPI_PATH = path.resolve(__dirname, '../../docs/openapi.json');

function resolveExactOrigin(rawUrl) {
  try {
    return new URL(rawUrl).origin;
  } catch {
    return String(rawUrl || '').replace(/\/+$/, '');
  }
}

function loadOpenApiSpec(specPath = DEFAULT_OPENAPI_PATH) {
  try {
    if (!fs.existsSync(specPath)) {
      return null;
    }
    const raw = fs.readFileSync(specPath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function shouldExposeApiDocs({
  isProduction = config.isProduction,
  enableApiDocs = config.ENABLE_API_DOCS,
} = {}) {
  return !isProduction || Boolean(enableApiDocs);
}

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
  requestTimeoutMs,
  docsRateLimitMax,
  exposeApiDocs,
  openApiSpecPath = DEFAULT_OPENAPI_PATH,
  dashboardRateLimitMax,
  dashboardSectionTimeoutMs,
  dashboardSectionRunners,
} = {}) {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());

  const allowedOrigin = resolveExactOrigin(config.CLIENT_URL);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (origin === allowedOrigin) return callback(null, true);
        return callback(null, false);
      },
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
  app.use(createRequestTimeout(requestTimeoutMs));

  const apiDocsEnabled =
    typeof exposeApiDocs === 'boolean'
      ? exposeApiDocs
      : shouldExposeApiDocs();

  if (apiDocsEnabled) {
    const docsLimiter = createDocsLimiter(docsRateLimitMax);
    const openApiSpec = loadOpenApiSpec(openApiSpecPath);
    if (openApiSpec) {
      app.use(
        '/api/docs',
        docsLimiter,
        helmet({
          contentSecurityPolicy: {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'", "'unsafe-inline'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:'],
            },
          },
        }),
        swaggerUi.serve,
        swaggerUi.setup(openApiSpec, {
          customSiteTitle: 'SkillSync API Docs',
        }),
      );
    }
  }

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
      dashboardRateLimitMax,
      dashboardSectionTimeoutMs,
      dashboardSectionRunners,
    }),
  );

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
