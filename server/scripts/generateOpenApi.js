import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import * as adminValidators from '../src/validators/adminValidator.js';
import * as applicationValidators from '../src/validators/applicationValidator.js';
import * as assessmentValidators from '../src/validators/assessmentValidator.js';
import * as authValidators from '../src/validators/authValidator.js';
import * as chatValidators from '../src/validators/chatValidator.js';
import * as jobValidators from '../src/validators/jobValidator.js';
import * as matchingValidators from '../src/validators/matchingValidator.js';
import * as mentoringValidators from '../src/validators/mentoringValidator.js';
import * as notificationValidators from '../src/validators/notificationValidator.js';
import * as opportunityValidators from '../src/validators/opportunityValidator.js';
import * as profileValidators from '../src/validators/profileValidator.js';
import * as projectValidators from '../src/validators/projectValidator.js';
import * as resumeValidators from '../src/validators/resumeValidator.js';
import * as roadmapValidators from '../src/validators/roadmapValidator.js';
import * as searchValidators from '../src/validators/searchValidator.js';
import * as sessionValidators from '../src/validators/sessionValidator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_OUTPUT_PATH = path.resolve(__dirname, '../../docs/openapi.json');

const VALIDATOR_MODULES = {
  admin: adminValidators,
  applications: applicationValidators,
  assessments: assessmentValidators,
  auth: authValidators,
  chat: chatValidators,
  jobs: jobValidators,
  matches: matchingValidators,
  mentoring: mentoringValidators,
  notifications: notificationValidators,
  opportunities: opportunityValidators,
  profile: profileValidators,
  projects: projectValidators,
  resumes: resumeValidators,
  roadmaps: roadmapValidators,
  search: searchValidators,
  sessions: sessionValidators,
};

const TAG_LABELS = {
  health: 'Health',
  auth: 'Auth',
  profile: 'Profile',
  skills: 'Skills',
  users: 'Users',
  assessments: 'Assessments',
  roadmaps: 'Roadmaps',
  matches: 'Matching',
  connections: 'Connections',
  blocks: 'Blocks',
  chat: 'Chat',
  notifications: 'Notifications',
  projects: 'Projects',
  resumes: 'Resumes',
  jobs: 'Jobs',
  opportunities: 'Opportunities',
  applications: 'Applications',
  mentoring: 'Mentoring',
  sessions: 'Sessions',
  search: 'Search',
  admin: 'Admin',
};

const PUBLIC_ROUTES = new Set([
  'GET /api/health',
  'GET /api/health/ready',
  'POST /api/auth/register',
  'POST /api/auth/login',
  'POST /api/auth/verify-email',
  'POST /api/auth/resend-verification',
  'POST /api/auth/forgot-password',
  'POST /api/auth/reset-password',
  'GET /api/notifications/unsubscribe',
  'POST /api/notifications/unsubscribe',
]);

const USER_ONLY_ROUTES = new Set([
  'GET /api/auth/me',
  'POST /api/auth/change-password',
  'POST /api/auth/logout-all',
]);

function extractMountPrefix(layer) {
  if (!layer.regexp) return '';
  if (layer.regexp.fast_slash) return '';
  const src = layer.regexp.source
    .replace('^\\/', '/')
    .replace('\\/?(?=\\/|$)', '')
    .replace('\\/?$', '')
    .replace(/\\\//g, '/')
    .replace(/\$$/, '');
  if (src.startsWith('/(?=')) return '';
  return src;
}

function normalizePath(prefix, subPath) {
  const joined = `${prefix}/${subPath || ''}`
    .replace(/\/+/g, '/')
    .replace(/\/$/, '');
  return joined || '/';
}

function toOpenApiPath(expressPath) {
  return expressPath.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

export function collectExpressRoutes(router, basePrefix = '/api') {
  const collected = [];

  function walk(stack, currentPrefix) {
    for (const layer of stack || []) {
      if (layer.route && layer.route.path) {
        const paths = Array.isArray(layer.route.path)
          ? layer.route.path
          : [layer.route.path];
        const methods = Object.keys(layer.route.methods || {})
          .filter((m) => layer.route.methods[m])
          .map((m) => m.toUpperCase());

        for (const p of paths) {
          const fullPath = normalizePath(currentPrefix, p);
          for (const method of methods) {
            collected.push({ method, path: fullPath });
          }
        }
      } else if (layer.name === 'router' && layer.handle?.stack) {
        const mount = extractMountPrefix(layer);
        walk(layer.handle.stack, normalizePath(currentPrefix, mount));
      }
    }
  }

  walk(router.stack, basePrefix);

  const seen = new Set();
  const deduped = [];
  for (const item of collected) {
    const key = `${item.method} ${item.path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  deduped.sort((a, b) =>
    a.path === b.path
      ? a.method.localeCompare(b.method)
      : a.path.localeCompare(b.path),
  );
  return deduped;
}

function inferTag(fullPath) {
  const segment = fullPath.split('/')[2] || 'general';
  return TAG_LABELS[segment] || segment;
}

function inferAuth(method, fullPath) {
  const key = `${method} ${fullPath}`;
  if (PUBLIC_ROUTES.has(key)) {
    return 'public';
  }
  if (USER_ONLY_ROUTES.has(key)) {
    return 'user';
  }
  if (fullPath.startsWith('/api/admin')) {
    return 'role:admin';
  }
  if (fullPath.startsWith('/api/mentoring')) {
    return 'role:mentor';
  }
  if (
    method === 'POST' &&
    (fullPath === '/api/opportunities' ||
      fullPath.startsWith('/api/opportunities/') &&
        (fullPath.endsWith('/close') ||
          fullPath.endsWith('/reopen') ||
          fullPath.endsWith('/applicants')))
  ) {
    return 'role:mentor';
  }
  return 'verified';
}

function safeZodToJson(schema) {
  if (!schema) return null;
  try {
    if (typeof z.toJSONSchema === 'function') {
      const json = z.toJSONSchema(schema, { unrepresentable: 'any' });
      if (json && typeof json === 'object') {
        delete json.$schema;
        return json;
      }
    }
  } catch {
    // Fallback to zod-to-json-schema below
  }
  try {
    const json = zodToJsonSchema(schema, { target: 'openApi3' });
    if (json && typeof json === 'object') {
      delete json.$schema;
      return json;
    }
  } catch {
    return null;
  }
  return null;
}

function buildModuleSchemaHints() {
  const schemas = {};
  for (const [mod, exportsObj] of Object.entries(VALIDATOR_MODULES)) {
    for (const [name, value] of Object.entries(exportsObj)) {
      if (
        value &&
        typeof value === 'object' &&
        typeof value.safeParse === 'function' &&
        name.endsWith('Schema')
      ) {
        const jsonSchema = safeZodToJson(value);
        if (jsonSchema && jsonSchema.type === 'object') {
          schemas[`${mod}_${name}`] = jsonSchema;
        }
      }
    }
  }
  return schemas;
}

function findMatchingSchemas(method, fullPath, componentSchemas) {
  const seg = fullPath.split('/')[2] || '';
  const tail = fullPath.split('/').slice(3).join('/').toLowerCase();
  const candidates = [];

  for (const [schemaKey, schemaObj] of Object.entries(componentSchemas)) {
    if (!schemaKey.startsWith(`${seg}_`)) continue;
    const rawName = schemaKey
      .slice(seg.length + 1)
      .replace(/Schema$/, '')
      .toLowerCase();

    if (
      (tail === '' && (rawName === 'create' || rawName === 'list' || rawName === 'search' || rawName === 'query')) ||
      (tail && tail.replace(/[^a-z0-9]/g, '').includes(rawName.replace(/[^a-z0-9]/g, '').slice(0, 6)))
    ) {
      candidates.push({ schemaKey, schemaObj });
    }
  }

  let bodyRef = null;
  let queryRef = null;

  for (const { schemaKey, schemaObj } of candidates) {
    const props = schemaObj.properties || {};
    if (!bodyRef && props.body && ['POST', 'PUT', 'PATCH'].includes(method)) {
      bodyRef = `#/components/schemas/${schemaKey}`;
    }
    if (!queryRef && props.query && method === 'GET') {
      queryRef = `#/components/schemas/${schemaKey}`;
    }
  }

  return { bodyRef, queryRef };
}

function buildErrorResponses(authLevel) {
  const responses = {
    200: {
      description: 'Successful response wrapped in the standard SkillSync envelope.',
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ApiSuccessEnvelope' },
        },
      },
    },
    429: {
      description: 'Rate limit exceeded.',
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ApiErrorEnvelope' },
        },
      },
    },
  };

  if (authLevel === 'role:admin') {
    responses[404] = {
      description: 'Hidden from unauthenticated and non-admin callers (stealth 404).',
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ApiErrorEnvelope' },
        },
      },
    };
  } else if (authLevel !== 'public') {
    responses[401] = {
      description: 'Authentication required, expired, or revoked.',
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ApiErrorEnvelope' },
        },
      },
    };
    if (authLevel === 'verified' || authLevel === 'role:mentor') {
      responses[403] = {
        description: 'Email verification required or insufficient role/permission.',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ApiErrorEnvelope' },
          },
        },
      };
    }
  }

  return responses;
}

export function buildOpenApiSpec(router) {
  if (!router) {
    throw new Error('buildOpenApiSpec requires an Express router instance.');
  }
  const routes = collectExpressRoutes(router, '/api');
  const componentSchemas = buildModuleSchemaHints();

  componentSchemas.ApiSuccessEnvelope = {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: true },
      data: { type: 'object', additionalProperties: true },
    },
    required: ['success', 'data'],
  };

  componentSchemas.ApiErrorEnvelope = {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: false },
      error: {
        type: 'object',
        properties: {
          code: { type: 'string' },
          message: { type: 'string' },
          details: { type: 'array', items: { type: 'object', additionalProperties: true } },
        },
        required: ['code', 'message'],
      },
    },
    required: ['success', 'error'],
  };

  const paths = {};
  const gaps = [];

  for (const { method, path: fullPath } of routes) {
    const oapiPath = toOpenApiPath(fullPath);
    if (!paths[oapiPath]) {
      paths[oapiPath] = {};
    }

    const authLevel = inferAuth(method, fullPath);
    const tag = inferTag(fullPath);
    const lowerMethod = method.toLowerCase();
    const paramMatches = Array.from(fullPath.matchAll(/:([A-Za-z0-9_]+)/g)).map(
      (m) => ({
        name: m[1],
        in: 'path',
        required: true,
        schema: { type: 'string' },
      }),
    );

    const { bodyRef, queryRef } = findMatchingSchemas(
      method,
      fullPath,
      componentSchemas,
    );

    if (
      !bodyRef &&
      !queryRef &&
      ['POST', 'PUT', 'PATCH'].includes(method) &&
      !PUBLIC_ROUTES.has(`${method} ${fullPath}`)
    ) {
      gaps.push(`${method} ${fullPath}`);
    }

    const operation = {
      tags: [tag],
      summary: `${method} ${fullPath}`,
      description: `Auth requirement: ${authLevel}. Standard envelope responses.`,
      'x-auth-level': authLevel,
      parameters: paramMatches,
      responses: buildErrorResponses(authLevel),
    };

    if (authLevel !== 'public') {
      operation.security = [{ BearerAuth: [] }];
    }

    if (bodyRef) {
      operation.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: bodyRef },
          },
        },
      };
    }

    if (queryRef) {
      operation['x-query-schema'] = { $ref: queryRef };
    }

    paths[oapiPath][lowerMethod] = operation;
  }

  return {
    openapi: '3.0.3',
    info: {
      title: 'SkillSync API',
      version: '1.0.0',
      description:
        'Generated OpenAPI specification introspected from the live Express router stack and Zod validator schemas.',
    },
    servers: [{ url: '/', description: 'SkillSync API server root' }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: componentSchemas,
    },
    paths,
    'x-schema-gaps': gaps,
  };
}

async function main() {
  if (!process.env.NODE_ENV) process.env.NODE_ENV = 'test';
  if (!process.env.MONGO_URI) {
    process.env.MONGO_URI = 'mongodb://localhost:27017/skillsync_docs_gen';
  }
  if (!process.env.CLIENT_URL) {
    process.env.CLIENT_URL = 'http://localhost:3000';
  }
  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = 'docs-generation-placeholder-value-not-used-in-runtime';
  }

  const { createApiRouter } = await import('../src/routes/index.js');
  const spec = buildOpenApiSpec(createApiRouter());
  await fs.mkdir(path.dirname(DEFAULT_OUTPUT_PATH), { recursive: true });
  await fs.writeFile(
    DEFAULT_OUTPUT_PATH,
    `${JSON.stringify(spec, null, 2)}\n`,
    'utf8',
  );
  const routeCount = Object.values(spec.paths).reduce(
    (sum, methods) => sum + Object.keys(methods).length,
    0,
  );
  process.stdout.write(
    `Generated docs/openapi.json (${routeCount} operations, ${spec['x-schema-gaps'].length} schema gaps).\n`,
  );
}

const isCliEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCliEntry) {
  main().catch((err) => {
    process.stderr.write(`Failed to generate OpenAPI spec: ${err.message}\n`);
    process.exit(1);
  });
}
