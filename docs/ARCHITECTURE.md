# SkillSync Architecture

## 1. High-Level Diagram

```text
+-----------------------------------------------------------------------+
|  Browser (React SPA — Vercel)                                         |
|  - Route-level lazy chunks, Zustand stores, Socket.io client          |
|  - Auth: Bearer JWT in Authorization header (no cookies)              |
+-----------------------+--------------------------+--------------------+
                        | HTTPS (/api/*)           | WSS (/socket.io)
                        v                          v
+-----------------------------------------------------------------------+
|  Express 4 API + Socket.io Server (Render, single Node.js instance)   |
|  - helmet, exact-origin cors, compression, 1mb JSON limit             |
|  - mongoSanitize, hpp, pino requestLogger, 30s requestTimeout         |
|  - Rate limiters (trust proxy = 1) -> Zod validation -> Controllers   |
|  - Optional Swagger UI at /api/docs (non-prod or ENABLE_API_DOCS=true)|
|  - In-process sweeper (setInterval + boot catch-up, overlap-guarded)  |
+----+-------------+-------------+--------------+--------------+--------+
     |             |             |              |              |
     v             v             v              v              v
 MongoDB Atlas  Cloudinary     Brevo      Google Gemini     Adzuna
 (Mongoose)    (avatars +   (transactional  (AI features,   (live job
               resumes)      HTTP email)   redacted inputs)  search)
```

## 2. Request Flow

1. Client sends HTTP request with `Authorization: Bearer <jwt>` (except public routes: `/api/health*`, `/api/auth/{register,login,verify-email,resend-verification,forgot-password,reset-password}`, and `/api/notifications/unsubscribe`).
2. Middleware stack executes in order: `helmet` → exact-origin `cors` → `compression` → body parsers (`1mb`) → `mongoSanitize` → `hpp` → `requestLogger` (redacted, query-free) → `requestTimeout` (30s, bypasses multipart uploads) → `generalLimiter` (skips 3 count endpoints).
3. Route-level guards execute: `protect` (verifies JWT signature, expiry, `isActive`, and `tokenVersion`), `requireVerified`, and optional `authorize(role)` (or `requireAdminOrNotFound` returning stealth `404` for `/api/admin/*`).
4. Route-level rate limiter & Zod `.strict()` validator run (`422 VALIDATION_ERROR` on failure).
5. Controller delegates to Service layer (business logic, ownership/blocking checks, Mongoose models, external integrations).
6. Responses use standard envelopes: `{ success: true, data }` or `{ success: false, error: { code, message, details? } }`.

## 3. Data Model Summary & Key Indexes

All collections live in MongoDB Atlas via Mongoose (`server/src/models/`):

| Collection / Model | Purpose & Key Relationships | Key Indexes |
| --- | --- | --- |
| `User` | Auth credentials, role (`learner \| mentor \| admin`), `tokenVersion`, profile, skills, mentor fields, discoverability | `{ role: 1, isActive: 1, emailVerified: 1 }`, `{ name: 1 }`, `{ 'profile.skills.key': 1 }`, `{ 'profile.isDiscoverable': 1 }`, unique `email` |
| `Skill` | Normalized skill catalog for suggestions & verification | `{ usageCount: -1, key: 1 }`, unique `key` |
| `Block` | User-to-user blocking pairs | unique `{ blocker: 1, blocked: 1 }`, `{ blocked: 1 }` |
| `Dismissal` | Match dismissals | unique `{ user: 1, dismissedUser: 1 }` |
| `Connection` | Peer & mentorship requests between users | `{ recipient: 1, status: 1, createdAt: -1 }`, `{ requester: 1, status: 1, createdAt: -1 }`, unique active pair index |
| `AssessmentQuestion` | AI-generated assessment questions | `{ skillKey: 1, level: 1, status: 1 }` |
| `AssessmentAttempt` | Timed attempts & scoring | `{ user: 1, status: 1 }`, `{ user: 1, skillKey: 1, level: 1, createdAt: -1 }` |
| `QuestionReport` | Flagged assessment questions | unique `{ question: 1, user: 1 }` |
| `Roadmap` | Phased AI study plans owned by `User` | `{ user: 1, status: 1, updatedAt: -1 }` |
| `MatchInsight` | Cached AI match explanations | unique `{ pairKey: 1, type: 1, direction: 1 }`, TTL `expiresAt` |
| `Conversation` | 1:1 DM threads + per-user read/emailed pointers | `{ participants: 1, lastMessageAt: -1 }` |
| `Room` | Study rooms & project-linked team chat rooms | `{ 'members.user': 1, status: 1 }`, `{ visibility: 1, status: 1, lastMessageAt: -1 }`, `{ owner: 1, status: 1 }`, sparse `{ linkedProject: 1 }`, text `{ name, tags }` |
| `Message` | DM & room messages with idempotent `clientId` | `{ conversation: 1, createdAt: -1, _id: -1 }`, `{ room: 1, createdAt: -1, _id: -1 }` |
| `Notification` | In-app notifications + email queue (90-day TTL) | `{ user: 1, createdAt: -1, _id: -1 }`, `{ user: 1, readAt: 1, createdAt: -1, _id: -1 }`, sweeper/TTL indexes |
| `NotificationPreference` | Per-user category in-app & email flags | unique `user` |
| `Project` | Team projects linked to a `Room` | `{ 'members.user': 1, status: 1 }`, `{ visibility: 1, status: 1, updatedAt: -1 }`, `{ lookingFor: 1 }`, `{ owner: 1, status: 1 }`, text `{ title, description }` |
| `ProjectInvite` | Join requests & invitations | `{ user: 1, status: 1 }`, `{ project: 1, status: 1, kind: 1, createdAt: -1 }` |
| `Task` | Kanban tasks with optimistic `version` | `{ project: 1, column: 1, position: 1 }`, `{ assignee: 1, column: 1, dueDate: 1 }`, unique `{ project: 1, number: 1 }` |
| `Resume` | Uploaded PDF/DOCX metadata (Cloudinary publicId) | `{ user: 1, createdAt: -1 }`, `{ user: 1, textHash: 1 }` |
| `ResumeAnalysis` | Structured Gemini insights for a resume | `{ user: 1, createdAt: -1 }` |
| `ResumeAccessLog` | Audit log for poster resume downloads | `{ application: 1, accessedAt: -1 }`, `{ accessedBy: 1, accessedAt: -1 }` |
| `JobListing` | Cached Adzuna listings (3-day TTL) | TTL `expiresAt`, `{ country: 1, postedAt: -1 }` |
| `JobSearchCache` | Cached search result lists (TTL) | TTL `expiresAt` |
| `JobDailyQuota` | Per-user daily AI fit explanation quota | TTL `expiresAt` |
| `JobFitInsight` | Cached AI job-fit explanations | unique `{ user: 1, jobKey: 1 }`, TTL `expiresAt`, `{ user: 1, createdAt: -1 }` |
| `JobPreference` | Saved job filter preferences | unique `user` |
| `SavedJob` | User-bookmarked job snapshots (max 100) | `{ user: 1, savedAt: -1 }` |
| `Opportunity` | Mentor-posted internships/projects/referrals | `{ status: 1, createdAt: -1 }`, `{ poster: 1, status: 1 }`, `{ requiredSkills: 1 }` |
| `Application` | Tracked external jobs & opportunity applications | `{ applicant: 1, kind: 1, status: 1, updatedAt: -1 }`, `{ opportunity: 1, status: 1, createdAt: -1 }`, `{ applicant: 1, kind: 1, createdAt: -1 }` |
| `Report` | User moderation reports for opportunities | unique `{ reporter: 1, targetId: 1 }`, `{ reporter: 1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }`, `{ targetId: 1, status: 1 }` |
| `AvailabilityRule` | Mentor weekly availability windows (wall-clock TZ) | `{ mentor: 1, weekday: 1, startMinute: 1 }` |
| `AvailabilityException` | Blocked mentor dates (`YYYY-MM-DD`) | unique `{ mentor: 1, date: 1 }` |
| `MentorSettings` | Duration, buffer, notice, meeting link | unique `mentor` |
| `Session` | 1:1 bookings (UTC instants + reminder claims) | `{ mentor: 1, startsAt: 1 }`, `{ learner: 1, startsAt: 1 }`, `{ status: 1, startsAt: 1 }`, unique active slot partial index |
| `AuditLog` | Append-only admin action log (365-day TTL, no IP) | `{ createdAt: -1 }`, TTL `createdAt` (365d), `{ targetId: 1, createdAt: -1 }`, `{ actor: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }` |

*Query bounding audit:* List endpoints, global search (`max 5/type`), and sweeper batches (`NOTIFICATION_SWEEP_BATCH_LIMIT`) all apply explicit `.limit()` / pagination.

## 4. Real-Time & Background Sweeper Architecture

- **Socket.io (`server/src/socket/index.js` + `server/src/services/chat/realtime.js`):** Authenticates on handshake using the JWT bearer token and verifies `isActive` + `tokenVersion`. Users join personal rooms (`user:<id>`) for notifications, unread counts, and session/admin disconnect events (`disconnectUserSockets`). Active chat rooms and Kanban boards use scoped room channels.
- **Presence:** Tracked in memory on the single Node.js instance (`isUserOnline(userId)`). Online users skip delayed unread DM email reminders.
- **Sweeper (`server/src/services/notifications/sweeper.js`):** Single `setInterval` loop plus a boot catch-up sweep, guarded by an in-memory `running` flag to prevent overlapping ticks and cleared cleanly on shutdown via `defaultSweeper.stop()`. Processes:
  1. Unconfirmed session expiries (48h / past start)
  2. Confirmed session auto-completions (14d after end)
  3. 24h and 1h session reminders (atomic claim updates; >30m late reminders suppressed)
  4. Pending notification email queue (respects preferences + 10/day cap + retry backoff)
  5. Unread DM reminder emails (offline users only, cooldown-claimed atomically)

## 5. AI Service Design

- **Single server-side client (`server/src/services/ai/`):** Wraps `@google/genai` with `GEMINI_API_KEY`, configurable `GEMINI_MODEL` (default `gemini-2.5-flash`), and bounded `GEMINI_TIMEOUT_MS` (default `25000ms`). Never exposed to the client.
- **Privacy & Redaction:** Resume text runs through `redactResumeText` (removing emails, phone numbers, URLs, and street addresses) before being passed to Gemini.
- **Deterministic Fallbacks & Caching:** Job fit scoring is deterministic first, with on-demand AI explanations cached in `JobFitInsight`. Match explanations cache in `MatchInsight`. Missing keys in non-production return `503 SERVICE_NOT_CONFIGURED` cleanly without mock data.
