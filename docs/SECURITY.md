# SkillSync Security Controls & Audit Summary

This document summarizes the security controls verified across the SkillSync API and React client, remaining dependency audit findings, and recommended deployment headers.

## 1. HTTP Hardening & Headers

- **Helmet (API):** Enabled globally via `app.use(helmet())` in `server/src/app.js`. Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Strict-Transport-Security`, `Cross-Origin-*`, and restrictive defaults. On the optional Swagger UI route (`/api/docs`), a scoped CSP allows Swagger UI's inline script/style bootstrap only when docs are enabled.
- **Static Client Headers (`client/vercel.json`):** Sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`, plus immutable caching on `/assets/(.*)` only.
- **Recommended CSP (not blindly enabled on Vercel):** Because this SPA loads Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) and connects to your deployed API origin over HTTPS and WSS, verify the exact policy against your live hostnames in report-only mode before enforcing:
  ```
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://res.cloudinary.com; connect-src 'self' https://<your-api-host> wss://<your-api-host>; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
  ```
  Note: `script-src` currently needs `'unsafe-inline'` for the small pre-paint theme script in `client/index.html` unless moved to a hashed script or external file.
- **CORS:** `server/src/app.js` normalizes `CLIENT_URL` via `new URL(config.CLIENT_URL).origin` and uses an exact-match origin callback (`credentials: true`, no wildcard `*`). Requests with no `Origin` header (server-to-server/health probes) are permitted; any unlisted browser origin receives no `Access-Control-Allow-Origin` header.
- **Cookies:** No cookies or cookie-based sessions are used anywhere. Authentication uses `Authorization: Bearer <jwt>` headers exclusively.

## 2. Request Size, Parsing & Injection Defenses

- **JSON & URL-encoded body limits:** `express.json({ limit: '1mb' })` and `express.urlencoded({ extended: true, limit: '1mb' })`. Oversized bodies return a clean `413 PAYLOAD_TOO_LARGE` JSON envelope; malformed JSON returns `400 INVALID_JSON`.
- **File uploads:** Managed by `multer` in memory with strict byte caps (`2 MB` avatars, `5 MB` PDF/DOCX resumes), extension/MIME checks, and magic-byte validation via `file-type`.
- **NoSQL operator sanitization:** `express-mongo-sanitize()` strips `$` and `.` keys from request bodies, queries, and params globally.
- **HTTP parameter pollution:** `hpp()` prevents duplicate query parameter arrays from bypassing validators.
- **Validation:** Route payloads, params, and query strings are validated with strict Zod schemas (`validate(...)` middleware returning `422 VALIDATION_ERROR`).
- **Request timeout:** Non-multipart requests enforce a 30-second response timeout (`server/src/middleware/requestTimeout.js`) returning `504 REQUEST_TIMEOUT`.

## 3. Rate Limit Coverage

`app.set('trust proxy', 1)` ensures rate limiters key on the real client IP behind Render's reverse proxy.

| Route Group / Limiter | Window | Default Cap | Key |
| --- | --- | --- | --- |
| General API (`generalLimiter`, skips 3 lightweight count endpoints) | 15 min | 300 | Client IP |
| Lightweight counts (`/notifications/unread-count`, `/connections/counts`, `/chat/unread-summary`) | 1 min | 120 | User ID |
| Auth entry points (`createAuthLimiter`) | 15 min | 10 | Client IP |
| Unsubscribe (`createUnsubscribeLimiter`) | 15 min | 30 | Client IP |
| Skill suggest (`createSkillSuggestLimiter`) | 1 min | 120 | User ID |
| Avatar upload (`createAvatarUploadLimiter`) | 1 hr | 10 | User ID |
| Assessments (`createAssessmentStartLimiter` / read) | 1 hr / 15 min | 10 / 120 | User ID |
| Roadmaps (`hourly` / `daily` / read) | 1 hr / 24 hr / 15 min | 5 / 10 / 120 | User ID |
| Network / Connections (`create` / read) | 1 hr / 15 min | 30 / 120 | User ID |
| Chat (`roomCodeJoin` / read) | 1 hr / 15 min | 10 / 120 | User ID |
| Notifications read (`createNotificationReadLimiter`) | 15 min | 120 | User ID |
| Projects (`daily` / read) | 24 hr / 15 min | 5 / 240 | User ID |
| Resumes (`hourly` / `daily` / read) | 1 hr / 24 hr / 15 min | 5 / 15 / 120 | User ID |
| Jobs (`search` / read) | 1 hr / 15 min | 30 / 120 | User ID |
| Opportunities & Applications (`oppWrite` / `appWrite` / read) | 1 hr / 1 hr / 15 min | 30 / 60 / 180 | User ID |
| Sessions & Mentoring (`write` / read) | 1 hr / 15 min | 40 / 180 | User ID |
| Global Search (`createSearchLimiter`) | 1 min | 60 | User ID |
| Admin Panel (`createAdminLimiter`) | 1 min | 120 | User ID |
| Swagger UI `/api/docs` (`createDocsLimiter`, off in prod by default) | 1 min | 60 | Client IP |

*Known limit:* Rate-limit counters are stored in memory inside the single Node.js instance and reset on process restart or redeploy.

## 4. Authentication, Passwords & Enumeration Controls

- **JWT handling:** `JWT_SECRET` must be at least 32 characters (enforced at boot by Zod in `server/src/config/env.js`). Tokens expire via `JWT_EXPIRES_IN` (default `7d`) and carry `sub` and `tv` (`tokenVersion`). Every protected request reloads the user and checks `isActive` and `user.tokenVersion === payload.tv` so logout-all, password change/reset, and admin suspension revoke tokens immediately.
- **Password policy & hashing:** Enforced by `passwordPolicySchema` and hashed with `bcryptjs` (cost factor `12`). Login enforces lockout after 5 failed attempts.
- **User enumeration:** Login equalizes responses across unknown accounts and invalid passwords; forgot-password and resend-verification avoid confirming account existence.
- **Stealth Admin Routes:** `/api/admin/*` runs `requireAdminOrNotFound` before rate limiting, returning `404 NOT_FOUND` to all unauthenticated, invalid, unverified, suspended, or non-admin callers.
- **Router auth coverage test:** `server/tests/securityHardening.test.js` inspects the Express router stack and fails if any route outside the explicit public/user whitelist is mounted without auth middleware.

## 5. Logging & Error Redaction

- Production request logs via `pino-http` record only `method`, query-free `path`, `status`, `responseTime`, `requestId`, and `userId` (when authenticated). Headers, IPs, cookies, and request bodies are omitted.
- Error logs keep `stack` and `code` for diagnostics while passing strings through `redactSecrets()` to strip MongoDB URIs with credentials, bearer tokens, Google API keys, and Brevo keys, and stripping HTTP client blobs (`config`, `response`).
- In production (`NODE_ENV=production`), `500` responses return generic `"An unexpected error occurred"` without stack traces or internal messages.

## 6. Dependency Audit Findings

Observed via `npm --prefix server audit`, `npm --prefix client audit`, and `bun audit` (no blind `--force` upgrades run; Express stays on `4.x`):

| Workspace | Package | Severity | Runtime / Dev | Status & Rationale |
| --- | --- | --- | --- | --- |
| `server` | `mongoose` / `mongodb` | Critical | Runtime | `npm audit` recommends major bump `mongoose@9.13.6` (breaking major upgrade outside Module 15 scope). All queries are schema-validated and sanitized with `express-mongo-sanitize`. Plan a dedicated Mongoose 9 upgrade after launch. |
| `server` | `zod` | High | Runtime | `npm audit` recommends major bump `zod@4.6.7`. Note: the root workspace already installs `zod@4.6.7` in hoisted `node_modules`, while `server/package.json` pins `^3.24.1` for standalone installs. Keep aligned carefully when upgrading standalone server deploys. |
| `server` | `jest` & transitive `@jest/*`, `babel-jest`, `glob`, `minimatch`, `nodemon` | Moderate | Dev-only | Not installed or executed in production runtime (`NODE_ENV=production` / `npm start`). `fixAvailable` requires major Jest jump. |
| `client` | `react-router-dom` / `react-router` | Moderate / High | Runtime (client bundle) | `npm audit` recommends major bump `react-router-dom@7.18.8`. Left on `6.28.x` in `client/package.json` to avoid breaking route guard changes during final hardening. Note: root hoisted `node_modules` uses `react-router-dom@7.18.7`. |
| root (`bun.lock`) | `glob`, `minimatch` | Moderate | Dev-only | Transitive dependencies of `jest`, `eslint`, and `nodemon`; unreachable in production runtime. |
