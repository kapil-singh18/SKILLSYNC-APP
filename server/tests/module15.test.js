import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jest } from '@jest/globals';
import request from 'supertest';
import {
  buildOpenApiSpec,
  collectExpressRoutes,
} from '../scripts/generateOpenApi.js';
import { createApp, shouldExposeApiDocs } from '../src/app.js';
import { requireAdminOrNotFound } from '../src/middleware/adminAuth.js';
import { protect } from '../src/middleware/auth.js';
import { createApiRouter } from '../src/routes/index.js';
import { createGracefulShutdown } from '../src/utils/shutdown.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

const EXPLICIT_PUBLIC_ROUTES = new Set([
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

function walkRoutesWithMiddleware(router, basePrefix = '/api') {
  const results = [];

  function extractMount(layer) {
    if (!layer.regexp || layer.regexp.fast_slash) return '';
    const src = layer.regexp.source
      .replace('^\\/', '/')
      .replace('\\/?(?=\\/|$)', '')
      .replace('\\/?$', '')
      .replace(/\\\//g, '/')
      .replace(/\$$/, '');
    return src.startsWith('/(?=') ? '' : src;
  }

  function joinPath(prefix, sub) {
    return `${prefix}/${sub || ''}`.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
  }

  function isAuthMiddleware(fn) {
    if (typeof fn !== 'function') return false;
    return fn === protect || fn === requireAdminOrNotFound;
  }

  function walk(stack, prefix, inheritedAuth) {
    let localAuth = inheritedAuth;
    for (const layer of stack || []) {
      if (!layer.route && layer.name !== 'router') {
        if (isAuthMiddleware(layer.handle)) {
          localAuth = true;
        }
        continue;
      }

      if (layer.route && layer.route.path) {
        const routeHasAuth =
          localAuth ||
          (layer.route.stack || []).some((sub) => isAuthMiddleware(sub.handle));
        const paths = Array.isArray(layer.route.path)
          ? layer.route.path
          : [layer.route.path];
        const methods = Object.keys(layer.route.methods || {})
          .filter((m) => layer.route.methods[m])
          .map((m) => m.toUpperCase());

        for (const p of paths) {
          for (const method of methods) {
            results.push({
              method,
              path: joinPath(prefix, p),
              hasAuth: routeHasAuth,
            });
          }
        }
      } else if (layer.name === 'router' && layer.handle?.stack) {
        const nextPrefix = joinPath(prefix, extractMount(layer));
        walk(layer.handle.stack, nextPrefix, localAuth);
      }
    }
  }

  walk(router.stack, basePrefix, false);
  return results;
}

describe('Module 15 — Production Hardening, Docs & Secret Hygiene', () => {
  it('ensures every non-whitelisted Express route is protected by auth middleware', () => {
    const router = createApiRouter();
    const walked = walkRoutesWithMiddleware(router, '/api');
    expect(walked.length).toBeGreaterThan(100);

    const unprotected = walked.filter(
      (r) => !r.hasAuth && !EXPLICIT_PUBLIC_ROUTES.has(`${r.method} ${r.path}`),
    );
    expect(unprotected).toEqual([]);
  });

  it('shuts down sweeper, sockets, HTTP server, and database cleanly and idempotently', async () => {
    const order = [];
    const exit = jest.fn();
    const sweeper = { stop: jest.fn(() => order.push('sweeper')) };
    const closeSockets = jest.fn(async () => order.push('sockets'));
    const server = {
      close: jest.fn((cb) => {
        order.push('http');
        cb();
      }),
    };
    const disconnect = jest.fn(async () => order.push('db'));

    const shutdown = createGracefulShutdown({
      server,
      io: { close: jest.fn() },
      sweeper,
      closeSockets,
      disconnect,
      exit,
      timeoutMs: 2000,
    });

    await shutdown('SIGTERM');
    await shutdown('SIGINT'); // duplicate signal must be ignored

    expect(order).toEqual(['sweeper', 'sockets', 'http', 'db']);
    expect(sweeper.stop).toHaveBeenCalledTimes(1);
    expect(closeSockets).toHaveBeenCalledTimes(1);
    expect(server.close).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);

    const fatalExit = jest.fn();
    const fatalShutdown = createGracefulShutdown({
      sweeper: { stop: jest.fn() },
      disconnect: async () => {},
      exit: fatalExit,
    });
    await fatalShutdown('uncaughtException', new Error('boom'));
    expect(fatalExit).toHaveBeenCalledWith(1);
  });

  it('configures safe headers, asset caching, SPA rewrite, and no blind CSP in client/vercel.json', () => {
    const raw = fs.readFileSync(
      path.join(REPO_ROOT, 'client/vercel.json'),
      'utf8',
    );
    const cfg = JSON.parse(raw);

    expect(cfg.rewrites).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: '/(.*)', destination: '/index.html' }),
      ]),
    );

    const rootHeaders = cfg.headers.find((h) => h.source === '/(.*)')?.headers || [];
    const headerMap = new Map(rootHeaders.map((h) => [h.key, h.value]));

    expect(headerMap.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headerMap.get('Referrer-Policy')).toBe(
      'strict-origin-when-cross-origin',
    );
    expect(headerMap.get('X-Frame-Options')).toBe('DENY');
    expect(headerMap.get('Permissions-Policy')).toContain('camera=()');
    expect(headerMap.get('Permissions-Policy')).toContain('microphone=()');
    expect(headerMap.get('Permissions-Policy')).toContain('geolocation=()');
    expect(headerMap.has('Content-Security-Policy')).toBe(false);

    const assetHeaders =
      cfg.headers.find((h) => h.source === '/assets/(.*)')?.headers || [];
    const cacheCtrl = assetHeaders.find((h) => h.key === 'Cache-Control')?.value;
    expect(cacheCtrl).toContain('immutable');
  });

  it('generates valid docs/openapi.json covering every mounted route with no secret-looking strings', () => {
    const openApiPath = path.join(REPO_ROOT, 'docs/openapi.json');
    const raw = fs.readFileSync(openApiPath, 'utf8');
    const spec = JSON.parse(raw);

    expect(spec.openapi).toBe('3.0.3');
    expect(spec.components?.securitySchemes?.BearerAuth).toBeTruthy();

    const liveRoutes = collectExpressRoutes(createApiRouter(), '/api');
    const specKeys = new Set();
    for (const [p, methods] of Object.entries(spec.paths || {})) {
      for (const m of Object.keys(methods)) {
        specKeys.add(`${m.toUpperCase()} ${p.replace(/\{([^}]+)\}/g, ':$1')}`);
      }
    }

    for (const r of liveRoutes) {
      expect(specKeys.has(`${r.method} ${r.path}`)).toBe(true);
    }

    const generated = buildOpenApiSpec(createApiRouter());
    expect(Object.keys(generated.paths).length).toBe(
      Object.keys(spec.paths).length,
    );

    const secretPatterns = [
      new RegExp('mongodb\\+srv://[^"\\s]+:[^"\\s]+@'),
      new RegExp(['xkeysib', '-'].join('')),
      new RegExp(['AIza', '[0-9A-Za-z_-]{12,}'].join('')),
      new RegExp(['-----BEGIN ', 'PRIVATE KEY-----'].join('')),
    ];
    for (const pattern of secretPatterns) {
      expect(pattern.test(raw)).toBe(false);
    }
  });

  it('gates /api/docs off in production unless ENABLE_API_DOCS is true', async () => {
    expect(shouldExposeApiDocs({ isProduction: true, enableApiDocs: false })).toBe(
      false,
    );
    expect(shouldExposeApiDocs({ isProduction: true, enableApiDocs: true })).toBe(
      true,
    );
    expect(shouldExposeApiDocs({ isProduction: false, enableApiDocs: false })).toBe(
      true,
    );

    const hiddenApp = createApp({ exposeApiDocs: false });
    const hiddenRes = await request(hiddenApp).get('/api/docs/');
    expect(hiddenRes.status).toBe(404);

    const enabledApp = createApp({ exposeApiDocs: true });
    const enabledRes = await request(enabledApp).get('/api/docs/');
    expect(enabledRes.status).toBe(200);
    expect(enabledRes.text).toContain('SkillSync API Docs');
  });

  it('contains zero literal credential-looking URIs or known secret key prefixes across repo text files', () => {
    const scanDirs = [
      path.join(REPO_ROOT, 'client/src'),
      path.join(REPO_ROOT, 'server/src'),
      path.join(REPO_ROOT, 'server/scripts'),
      path.join(REPO_ROOT, 'server/tests'),
      path.join(REPO_ROOT, 'docs'),
    ];
    const scanFiles = [
      path.join(REPO_ROOT, 'README.md'),
      path.join(REPO_ROOT, '.env.example'),
      path.join(REPO_ROOT, 'client/.env.example'),
      path.join(REPO_ROOT, 'server/.env.example'),
    ].filter((f) => fs.existsSync(f));

    const allowedExts = new Set([
      '.js',
      '.jsx',
      '.ts',
      '.tsx',
      '.json',
      '.md',
      '.css',
      '.html',
      '.txt',
      '.xml',
      '.example',
    ]);

    function collectFiles(dir) {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name === 'dist') continue;
          collectFiles(full);
        } else if (allowedExts.has(path.extname(entry.name)) || entry.name.startsWith('.env')) {
          scanFiles.push(full);
        }
      }
    }

    for (const d of scanDirs) collectFiles(d);

    const forbiddenPatterns = [
      {
        label: 'mongodb+srv credential URI',
        regex: new RegExp(['mongodb\\+srv', '://[^\\s"\'`]+:[^\\s"\'`]+@'].join('')),
      },
      {
        label: 'cloudinary credential URI',
        regex: new RegExp(['cloudinary', '://[^\\s"\'`]+:[^\\s"\'`]+@'].join('')),
      },
      {
        label: 'Brevo key literal',
        regex: new RegExp(['xkeysib', '-[A-Za-z0-9]{4,}'].join('')),
      },
      {
        label: 'Google API key literal',
        regex: new RegExp(['AIza', '[0-9A-Za-z_-]{10,}'].join('')),
      },
      {
        label: 'Private key PEM block',
        regex: new RegExp(['-----BEGIN [A-Z ]*', 'PRIVATE KEY-----'].join('')),
      },
    ];

    const findings = [];
    for (const file of scanFiles) {
      const text = fs.readFileSync(file, 'utf8');
      for (const p of forbiddenPatterns) {
        if (p.regex.test(text)) {
          findings.push(`${path.relative(REPO_ROOT, file)}: ${p.label}`);
        }
      }
    }

    expect(findings).toEqual([]);
  });
});
