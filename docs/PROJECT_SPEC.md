# SkillSync — Project Specification

**Tagline:** Learn together. Grow faster.

---

## Module Status

- **Module 1 (Foundation, design system, and shell):** Done
- **Module 2 (Auth + transactional email):** Done
- **Module 3 (Profiles, roles, avatar, public profile, and skills catalog):** Done
- **Module 4 (AI skill assessments and profile verification):** Done
- **Module 5 (AI learning roadmaps and progress tracking):** Done
- **Module 6 (AI matching, connection/mentorship requests, and blocking):** Done
- **Module 7 (Real-time direct messaging and study rooms via Socket.io):** Done
- **Module 8 (Notifications: in-app center, email preferences, DM reminders, unsubscribe):** Done
- **Module 9 (Team projects, Kanban boards, invitations/requests, linked chat room sync):** Done
- **Module 10 (Resume upload, text extraction, deterministic ATS checks, AI analysis, and skill import):** Done
- **Module 11 (Live job discovery via Adzuna, deterministic fit scoring, skill gaps, AI fit explanations, and saved jobs):** Done
- **Module 12 (Application tracker, mentor-posted opportunities, applicant review, and signed resume access):** Done
- **Module 13 (Mentor availability, 1-on-1 session booking, reminders, .ics export, and completion notes):** Done
- **Modules 14–15:** Pending

---

## Binding Rules (Apply to This and Every Future Module)

1. Follow this specification exactly. Do NOT add features, pages, libraries, or UI elements that are not listed. Do NOT remove or rename anything listed. Do NOT swap any technology.
2. NO hardcoded data. Every user-facing value comes from the database or an API. Static marketing copy on the landing page is the only exception. Where data is absent, show a clean empty state. Never invent placeholder users, counts, or sample content.
3. NO mock layers, in-memory databases, or silent fallbacks that fake success. The server uses MongoDB Atlas via `MONGO_URI`. If a required env var is missing or the database is unreachable, fail fast with a clear error message.
4. NO secrets in code. All credentials come from env vars, and every var must appear in `.env.example`.
5. If something cannot run or be verified in this environment, say so explicitly in the report. Never pretend it works.
6. `docs/PROJECT_SPEC.md` is the canonical contract; future modules must be checked against this file.

---

## Locked Stack

- **Client:** React 18 + Vite, TailwindCSS, React Router v6 (lazy-loaded routes), Zustand, Axios, `lucide-react`, `zod`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` (Kanban board drag-and-drop)
- **Server:** Node.js 20+, Express 4.x (pinned to 4.x, do NOT upgrade to 5.x), Mongoose, Socket.io (added in Module 7), Zod for validation, `pino` + `pino-http` for logging, `bcryptjs`, `jsonwebtoken`, `cloudinary`, `multer`, `pdf-parse`, `mammoth`, `file-type`, `luxon` (IANA timezone & DST expansion)
- **Database:** MongoDB Atlas
- **Auth:** Custom JWT + `bcryptjs` (Module 2)
- **Email:** Brevo transactional HTTP API (Module 2)
- **AI:** Google Gemini API, server-side only
- **Files:** Cloudinary (`skillsync/avatars`, 512x512 face-crop, 2 MB max JPEG/PNG/WebP verified by magic bytes; `skillsync/resumes`, authenticated raw private PDF/DOCX up to 5 MB verified by `file-type` magic bytes, accessed via 5-minute signed download URLs)
- **Jobs Data:** Adzuna API
- **Deploy:** Vercel (client), Render (server), Atlas (db)

---

## Environment Variables

### Server (`server/.env`)
- `PORT` (default `5000`)
- `NODE_ENV` (`development | test | production`)
- `MONGO_URI` (MongoDB Atlas URI, required)
- `CLIENT_URL` (allowed CORS origin and link base URL, required)
- `LOG_LEVEL` (`fatal | error | warn | info | debug | trace | silent`)
- `JWT_SECRET` (required, minimum 32 characters)
- `JWT_EXPIRES_IN` (default `7d`)
- `EMAIL_PROVIDER` (`brevo | console`; must be `brevo` in production)
- `BREVO_API_KEY` (required in production or when `EMAIL_PROVIDER=brevo`)
- `EMAIL_FROM_NAME` (default `SkillSync`)
- `EMAIL_FROM_ADDRESS` (required in production or when `EMAIL_PROVIDER=brevo`)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (optional at boot; required by `npm run seed:admin`)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (required in production; in non-production, missing keys return `503 SERVICE_NOT_CONFIGURED` on avatar endpoints)
- `GEMINI_API_KEY` (required in production; in non-production, missing key returns `503 SERVICE_NOT_CONFIGURED` when AI generation is required)
- `GEMINI_MODEL` (default `gemini-2.5-flash`)
- `GEMINI_TIMEOUT_MS` (default `25000`)
- `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` (required in production; in non-production, missing keys return `503 SERVICE_NOT_CONFIGURED` on job endpoints)
- `ADZUNA_DEFAULT_COUNTRY` (lowercase 2-letter code, default `in`)
- `ADZUNA_TIMEOUT_MS` (default `10000`)

### Client (`client/.env`)
- `VITE_API_URL` (backend API base URL, required)

---

## Authentication & Token Strategy

- **Token Strategy:** A 7-day (`JWT_EXPIRES_IN=7d`) bearer token stored client-side in `localStorage` (`skillsync-auth` via Zustand `persist`, storing only `token`) with server-side revocation via `User.tokenVersion`. Every protected API request verifies the JWT signature, expiry, user existence, `isActive`, and exact match between `payload.tv` and `user.tokenVersion`.
- **Auth Flow:**
  1. `POST /api/auth/register` validates inputs, hashes password with `bcryptjs` (cost 12), creates a `learner` account (`role` cannot be set by client), stores only a SHA-256 hash of a 24h verification token, and sends a verification email via Brevo (`console` in non-production dev).
  2. `POST /api/auth/verify-email` hashes the submitted token, verifies non-expiry, sets `emailVerified: true`, and clears token fields.
  3. `POST /api/auth/login` runs constant-cost bcrypt comparison (including a dummy hash for unknown emails), locks accounts for 15 minutes after 5 consecutive failures (`423 ACCOUNT_LOCKED`), blocks unverified (`403 EMAIL_NOT_VERIFIED`) and disabled (`403 ACCOUNT_DISABLED`) accounts, and returns `{ token, user }` via `toSafeJSON()`.
  4. `POST /api/auth/forgot-password` / `POST /api/auth/reset-password` (30m expiry, 60s resend cooldown) and `POST /api/auth/change-password` / `POST /api/auth/logout-all` increment `tokenVersion` to immediately revoke prior sessions and send security notices.
  5. Client hydrates session on boot with `GET /api/auth/me` while displaying `PageSkeleton`, attaches `Authorization: Bearer <token>` via Axios interceptor, and clears session + redirects to `/login` with a toast on non-auth `401` responses.

---

## Profiles, Roles, Avatar & Skills Catalog (Module 3)

- **Embedded `User.profile` Subdocument:** `headline` (max 100), `bio` (max 600), `location` (max 80), `timezone` (validated IANA zone), `education` (`institution`, `fieldOfStudy`, `graduationYear` 1980–2100), `skills` (max 25 `{ name, key, level, verified, verifiedAt }`), `interests` (max 15, max 40 chars), `learningGoals` (max 10, max 100 chars), `availability` (max 28 unique `{ day, slot }`), `links` (`github`, `linkedin`, `portfolio` — HTTPS only), `avatar` (`{ url, publicId }`), `isDiscoverable` (default `true`), `mentor` (`expertise` max 10, `yearsOfExperience` 0–50, `statement` max 500, `acceptingMentees` default `true`).
- **Server-Controlled Verification Rule:** `skills[].verified` and `skills[].verifiedAt` can NEVER be written or modified via client profile endpoints (strict Zod schemas reject them with `422`, and server preserves existing verified flags by normalized `key`). Only Module 4 (Skill Assessments) sets `verified: true`.
- **Public Projection (`User.toPublicJSON()`):** Strict whitelist returning `{ id, name, role, createdAt, profile }` with `avatar: { url }` (never `publicId`), omitting `email`, auth/lock fields, `isDiscoverable`, and omitting `mentor` whenever `role !== 'mentor'`.
- **API Endpoints (all protected + email-verified):**
  - `GET /api/profile`, `PUT /api/profile` (strict `.strict()` schema, HTML/control-char sanitization, catalog upsert)
  - `PUT /api/profile/role` (`learner` ↔ `mentor`; enforces expertise ≥ 1, yearsOfExperience 0–50, statement ≥ 30 chars when enabling mentor; preserves mentor block in DB on switchback; blocks `admin`)
  - `POST /api/profile/avatar` (10 req/hr/user rate limit, 2 MB JPEG/PNG/WebP magic-byte verification, Cloudinary 512×512 face crop), `DELETE /api/profile/avatar`
  - `GET /api/skills/suggest?q=` (min 2 chars, prefix search sorted by `usageCount`)
  - `GET /api/users/:id` (404 for inactive, unverified, nonexistent, or non-discoverable profiles viewed by non-owners)
- **Seed Data:** `server/data/skills.json` + idempotent `npm --prefix server run seed:skills` + startup `ensureSkillsBootstrapped()`.

---

## AI Service & Skill Assessments (Module 4)

- **Reusable AI Client (`server/src/services/ai/geminiClient.js`):** Server-side only Gemini REST `generateContent` client (`x-goog-api-key` header, timeout via `AbortController`, 2 retries with backoff on `429`/5xx/network errors, `responseMimeType: 'application/json'`, code-fence stripping via `extractJsonText`, Zod schema validation via `generateJson({ system, prompt, schema, zodSchema, temperature })`). Logs only `{ model, latencyMs, outcome, attempts, statusCode }` (never prompts with user text or API keys). Reused by Modules 5, 6, 10, and 11.
- **Assessment Rules & Constants (`server/src/config/assessments.js`):**
  - 10 multiple-choice questions per attempt (`ASSESSMENT_QUESTION_COUNT = 10`), 15-minute duration (`ASSESSMENT_DURATION_MINUTES = 15`), 30-second submit grace window (`ASSESSMENT_GRACE_WINDOW_SECONDS = 30`), 70% pass threshold (`ASSESSMENT_PASS_PERCENT = 70`).
  - Question bank threshold: minimum 30 active questions per `skillKey + level` (`QUESTION_BANK_MIN_ACTIVE = 30`), generated in batches of 15 (`QUESTION_GENERATION_BATCH_SIZE = 15`) behind an in-process single-flight lock, with per-question Zod validation and SHA-256 deduplication.
  - Quotas & Abuse Controls: 1 `in_progress` attempt per user (enforced in service + partial unique Mongo index), 24-hour cooldown per failed `skillKey + level`, max 5 attempts per 24 hours across all skills, `POST /api/assessments/start` rate-limited to 10/hour/user, and `POST /api/assessments/questions/:id/report` auto-flags questions after 3 distinct user reports (`QUESTION_REPORT_FLAG_THRESHOLD = 3`).
- **Verified Skill Invariant:**
  - Profiles and public profiles label passing skills as **"Verified by assessment"** (never "certified").
  - `skills[].verified` and `skills[].verifiedAt` are set strictly server-side upon passing an assessment (and promote `skill.level` if the passed assessment level exceeds the profile skill's current level).
  - Users already verified at a skill level cannot re-take at the same or lower level (`409 ALREADY_VERIFIED`), but may take a strictly higher level.
  - Changing a verified skill's level or removing and re-adding the skill via `PUT /api/profile` resets `verified: false, verifiedAt: null` on the server (with an explicit confirmation dialog in `SkillEditor.jsx`).
- **Assessment Endpoints (all protected + email-verified):**
  - `GET /api/assessments/skills`, `POST /api/assessments/start`, `GET /api/assessments/attempts`, `GET /api/assessments/attempts/:id`, `PUT /api/assessments/attempts/:id/answers`, `POST /api/assessments/attempts/:id/submit`, `POST /api/assessments/questions/:id/report`.

---

## AI Learning Roadmaps & Progress Tracking (Module 5)

- **Data Model (`server/src/models/Roadmap.js`):**
  - Top-level fields: `user` (ref `User`), `title` (max 120), `goal` (max 120), `summary` (max 500), `startingLevel` (`beginner | intermediate | advanced`), `weeklyHours` (1–40), `durationWeeks` (server-computed real schedule duration), `status` (`active | completed | archived`), `model`, `startedAt`, `targetDate` (server-computed), `completedAt`, timestamps, compound index `{ user: 1, status: 1, updatedAt: -1 }`.
  - Embedded `phases`: 3–6 phases, each containing 2–8 `steps` (8–30 total steps across a roadmap). Step fields: `title` (max 120), `description` (max 400), `type` (`learn | practice | project | review`), `estimatedHours` (0.5–40), `skillKeys` (max 4 normalized lowercase keys), `searchQuery` (max 100), `plannedWeek` (server-computed), `completed`, `completedAt`.
  - Server-maintained `progress`: `{ completedSteps, totalSteps, totalHours, completedHours, percent }`.
- **No AI-Invented URLs Decision:** Gemini returns a concise generic `searchQuery` per step (with any URLs stripped server-side), never hyperlinks or specific third-party course/book titles. The client builds safe YouTube search links (`target="_blank" rel="noopener noreferrer"`).
- **Generation, Prompt Hygiene & Deterministic Scheduling (`server/src/services/roadmapService.js`):**
  - Reuses the Module 4 `geminiClient` (`generateJson`) with **no new environment variables**.
  - Prompt hygiene: sends only `goal`, `startingLevel`, `weeklyHours`, `durationWeeks`, and sanitized skill `{ name, level }` pairs wrapped in `<learning_goal>` and `<existing_skills>` delimiters treated strictly as untrusted data; never sends `email`, `name`, `bio`, or personal info.
  - Non-learning/harmful goals (`isLearningGoal: false`) immediately return `422 GOAL_NOT_SUPPORTED` with no retry; structurally invalid AI responses trigger 1 automatic retry before returning `503 AI_UNAVAILABLE`.
  - Deterministic scheduling: `plannedWeek = Math.max(1, Math.ceil(cumulativeHours / weeklyHours))`; `durationWeeks = maxPlannedWeek`; `targetDate = startedAt + durationWeeks * 7 days`.
- **Limits, Concurrency & Progress Invariants (`server/src/config/roadmaps.js`):**
  - Max 5 `active` roadmaps per user (`ROADMAP_MAX_ACTIVE = 5`; `archived` and `completed` roadmaps do not count toward the active limit). Active duplicate goals (case-insensitive) return `409 DUPLICATE_ROADMAP`.
  - Per-user in-flight lock prevents double submission (`409 GENERATION_IN_PROGRESS`); `POST /api/roadmaps` rate-limited to 5/hour and 10/day per user.
  - Toggling the final incomplete step transitions `status` to `completed` and sets `completedAt` (with `TODO(Module 8)` event marker); unchecking a step on a `completed` roadmap reverts `status` to `active` and clears `completedAt`; `archived` roadmaps block step updates (`409 ROADMAP_ARCHIVED`).
- **Roadmap Endpoints (all protected + email-verified):**
  - `GET /api/roadmaps/suggestions` (derived strictly from `user.profile`, zero AI calls), `GET /api/roadmaps`, `POST /api/roadmaps`, `GET /api/roadmaps/:id`, `PATCH /api/roadmaps/:id/steps/:stepId`, `PATCH /api/roadmaps/:id`, `DELETE /api/roadmaps/:id`.
- **Cross-Module Assessment Link:** Unverified `skillKeys` on roadmap steps link directly to `/assessments?skill=<key>`, pre-selecting that skill on `AssessmentsPage.jsx`.

---

## Deterministic Matching, AI Insights, Connections & Blocking (Module 6)

- **No New Environment Variables:** Reuses Module 4 `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS` via `geminiClient.generateJson`.
- **Data Models:**
  - `Connection` (`server/src/models/Connection.js`): `requester`, `recipient`, `type` (`peer | mentorship`), `status` (`pending | accepted | declined | cancelled`), `message` (max 300), `respondedAt`, `declinedAt`, timestamps; partial unique index `{ requester: 1, recipient: 1, type: 1 }` where `status in ['pending', 'accepted']`; `{ recipient: 1, status: 1, createdAt: -1 }`; `{ requester: 1, status: 1, createdAt: -1 }`.
  - `Dismissal` (`server/src/models/Dismissal.js`): `user`, `dismissedUser`, `createdAt`; unique `{ user: 1, dismissedUser: 1 }`.
  - `Block` (`server/src/models/Block.js`): `blocker`, `blocked`, `createdAt`; unique `{ blocker: 1, blocked: 1 }`; index `{ blocked: 1 }`.
  - `MatchInsight` (`server/src/models/MatchInsight.js`): `pairKey` (sorted IDs joined by `:`), `type` (`peer | mentor`), `direction`, `text` (max 200), `inputHash` (SHA-256 of normalized non-PII payload), `model`, `expiresAt` (7-day TTL index `{ expireAfterSeconds: 0 }`); unique `{ pairKey: 1, type: 1, direction: 1 }`.
- **Pure Deterministic Scoring Engine (`server/src/services/matching/score.js`):**
  - Peer weights (100): `sharedSkills` (25), `complementaryFit` (25, verified skills 1.5x), `sharedInterests` (20), `availabilityOverlap` (20, capped at 5 overlapping slots, scaled by timezone), `goalAlignment` (10).
  - Mentor weights (100): `expertiseMatch` (45, verified skills 1.5x), `mentorExperience` (10, capped at 10 years), `interests` (15), `availabilityOverlap` (20, capped at 5 slots, scaled by timezone), `goalAlignment` (10).
  - Whole-word/phrase boundary matching (`goalMatchesSkill`) prevents substring false positives (e.g. `Java` never matches `JavaScript`, while `C++` and `.NET` match accurately).
  - Fixed-reference UTC offset comparison (`computeTimezoneAdjustment`): `<= 4h` diff or missing/invalid timezone applies `scale = 1`; `> 4h` scales linearly down to `0.25` floor at `>= 12h`.
  - Minimum candidate score threshold: `15`. Pool cap: `500` active, verified, discoverable users sorted by `lastLoginAt: -1, updatedAt: -1`.
- **Candidate Exclusions & Strict Discover Projection (`server/src/services/matchingService.js`):**
  - Excludes self, `admin`, `isActive: false`, `emailVerified: false`, `profile.isDiscoverable === false`, blocks in either direction, dismissals, existing `pending` or `accepted` connections in either direction (of either type), and mentors with `acceptingMentees !== true` in `mentor` mode.
  - Projects strictly `{ id, name, role, avatar: { url }, headline, skills, interests, score, breakdown, sharedSkills, canHelpMe, iCanHelp, sharedInterests, overlappingSlots, timezoneOffsetDiffHours, insight, insightSource }` (plus safe `mentor` block when `role === 'mentor'`). Never exposes `email`, `bio`, `location`, `links`, `isDiscoverable`, `avatar.publicId`, or auth fields.
- **Batched Privacy-Preserving AI Insights (`server/src/services/matching/insights.js`):**
  - Only the top `8` candidates per page use `MatchInsight` cache / batched Gemini generation (`?insights=false` skips AI; candidates outside top 8 or AI errors fall back cleanly to deterministic `template` insights without failing discovery).
  - Prompt wraps strictly non-PII summaries (skills, interests, learning goals, match highlights, and mentor expertise/years) inside `<match_data>...</match_data>` keyed only by `"viewer"` and `"candidate-1..n"`—zero names, emails, user IDs, bios, locations, links, or avatars.
- **Connections, Cooldowns, Caps & Blocking (`server/src/services/connectionService.js`, `server/src/services/blockService.js`):**
  - Blocks self-requests (`422`), admin targets (`403`), inactive/unverified (`404`), blocked pairs (`403`), non-accepting mentors (`422 MENTOR_NOT_ACCEPTING`), reverse pending requests (`409 INCOMING_REQUEST_EXISTS` with `connectionId`), duplicates (`409`), 7-day post-decline cooldown (`429 REQUEST_COOLDOWN` with `retryAt`), max `20` outgoing pending (`429 OUTGOING_LIMIT_REACHED`), max `15`/day (`429 DAILY_REQUEST_LIMIT`), max `25` incoming mentorship pending (`429 MENTOR_REQUEST_CAPACITY`), and `30`/hr route rate limit.
  - Blocking cancels pending requests and deletes accepted connections between the pair, hides `GET /api/users/:id` (`404`) from blocked viewers, and `GET /api/blocks` exposes only `{ id, name, avatar: { url }, blockedAt }`.
- **Endpoints (all protected + email-verified):**
  - `GET /api/matches/discover`, `POST /api/matches/:userId/dismiss`, `DELETE /api/matches/dismissed`.
  - `POST /api/connections`, `GET /api/connections`, `GET /api/connections/requests/incoming`, `GET /api/connections/requests/outgoing`, `GET /api/connections/counts`, `GET /api/connections/status/:userId`, `PUT /api/connections/:id/accept`, `PUT /api/connections/:id/decline`, `PUT /api/connections/:id/cancel`, `DELETE /api/connections/:id`.
  - `GET /api/blocks`, `POST /api/blocks/:userId`, `DELETE /api/blocks/:userId`.

---

## Real-Time Direct Messaging & Study Rooms (Module 7)

- **No New Environment Variables:** Uses existing `CLIENT_URL` for Socket.io CORS and `JWT_SECRET` for socket handshake & periodic session re-verification.
- **Data Models:**
  - `Conversation` (`server/src/models/Conversation.js`): `participants` (2 distinct sorted `User` refs), unique positional index `{ 'participants.0': 1, 'participants.1': 1 }`, `{ participants: 1, lastMessageAt: -1 }`, `lastMessage` (`{ text, sender, createdAt }`, preview truncated to 120 chars), `lastMessageAt`, `reads` (`[{ user, lastReadAt, lastReadMessageId }]`), timestamps. Unread counts are computed dynamically from read pointers.
  - `Room` (`server/src/models/Room.js`): `name` (2–60), `topic` (max 200), `tags` (max 5, max 30 chars each), `visibility` (`public | private`), `owner` (ref `User`), `members` (`[{ user, role: 'owner' | 'member', joinedAt, lastReadAt, lastReadMessageId }]`), `maxMembers` (2–50, default 25), `inviteCode` (10-char unique sparse uppercase alphanumeric, private rooms only, owner-visible), `status` (`active | archived`), `lastMessageAt`, timestamps. Indexes: `{ 'members.user': 1, status: 1 }`, `{ visibility: 1, status: 1, lastMessageAt: -1 }`, `{ owner: 1, status: 1 }`, text index `{ name: 'text', tags: 'text' }`.
  - `Message` (`server/src/models/Message.js`): XOR validator ensuring exactly one of `conversation` or `room` is set, `sender` (ref `User`), `text` (plain text 1–2000 chars unless soft-deleted), `clientId` (max 64 chars), `deletedAt`, `createdAt`. Indexes: `{ conversation: 1, createdAt: -1, _id: -1 }`, `{ room: 1, createdAt: -1, _id: -1 }`, partial unique `{ sender: 1, clientId: 1 }` (`clientId` is a string).
- **Access, Sanitization & Realtime Rules:**
  - DMs require an `accepted`, unblocked `Connection` with an active, email-verified non-admin peer; connection removal or blocking emits `connection:ended` and disables further messaging; blocking also removes the blocked user from rooms owned by the blocker (`room:removed`) and blocks re-joining rooms owned by either blocked party.
  - Messages are stored and rendered strictly as plain text (control chars stripped, >3 consecutive blank lines collapsed, literal `<...>` preserved without stripping or HTML evaluation). Soft deletion clears `text`, sets `deletedAt`, emits `message:deleted`, and returns `{ deleted: true }` with no `text`.
  - Socket.io (`server/src/socket/index.js`): `maxHttpBufferSize: 10240`, `pingInterval: 25000`, `pingTimeout: 20000`, max `5` concurrent sockets per user, re-checks `User.tokenVersion`/`isActive`/`emailVerified` every `60s` on incoming events, rate-limits messages to `20 / 10s` per user across sockets (disconnecting at `5` violations), and uses single-instance in-memory presence tracking (`user:<id>` and `room:<id>` channels).
- **REST Endpoints (`/api/chat`, all protected + email-verified):**
  - `GET /api/chat/conversations`, `POST /api/chat/conversations/:userId`, `GET /api/chat/conversations/:userId/messages`
  - `GET /api/chat/rooms/mine`, `GET /api/chat/rooms/browse`, `POST /api/chat/rooms`, `GET /api/chat/rooms/:id`, `POST /api/chat/rooms/:id/join`, `POST /api/chat/rooms/join-by-code` (10/hr rate limit, generic non-enumerable error), `POST /api/chat/rooms/:id/leave`, `POST /api/chat/rooms/:id/transfer`, `PATCH /api/chat/rooms/:id`, `POST /api/chat/rooms/:id/invite-code/regenerate`, `DELETE /api/chat/rooms/:id/members/:userId`, `DELETE /api/chat/rooms/:id`, `GET /api/chat/rooms/:id/messages`
  - `DELETE /api/chat/messages/:id`, `POST /api/chat/read`, `GET /api/chat/unread-summary`, `GET /api/chat/presence`
- **Socket.io Events:**
  - **Client → Server (with ack `{ ok: true, data } | { ok: false, error: { code, message } }`):** `dm:send` (`{ toUserId, text, clientId }`), `room:join` (`{ roomId }`), `room:leave` (`{ roomId }`), `room:send` (`{ roomId, text, clientId }`), `typing` (`{ scope, targetId, isTyping }`), `read` (`{ scope, targetId, lastMessageId? }`).
  - **Server → Client:** `dm:new`, `room:new`, `room:updated`, `room:removed` (`{ roomId, reason }`), `message:deleted`, `typing`, `read:update`, `presence:update`, `connection:ended` (`{ userId, reason }`).

---

## Notifications & Email Preferences (Module 8)

- **No New Environment Variables:** Reuses Module 2 email service (`BREVO_API_KEY`, `EMAIL_PROVIDER`, `EMAIL_FROM_*`), `CLIENT_URL`, and `JWT_SECRET` (derives HMAC-SHA256 unsubscribe tokens via `server/src/utils/unsubscribeToken.js`).
- **Data Models:**
  - `Notification` (`server/src/models/Notification.js`): `user`, `type`, `category` (`connections | learning | system`), `title` (max 120), `body` (max 240), `link` (validated internal path starting with `/`, never external URLs or `//`), `actor` (ref), `data` (max 1KB), `inApp` (internal visibility flag), `collapseKey`, `count`, `readAt`, `emailStatus` (`none | pending | sent | skipped | failed`), `emailAfter`, `emailAttempts`, `emailSentAt`, `createdAt`. Indexes: `{ user: 1, createdAt: -1, _id: -1 }`, `{ user: 1, readAt: 1, createdAt: -1, _id: -1 }`, partial `{ emailStatus: 1, emailAfter: 1 }` (`emailStatus === 'pending'`), unique partial `{ user: 1, collapseKey: 1 }` (`collapseKey` is string & `readAt: null`), 90-day TTL on `createdAt`.
  - `NotificationPreference` (`server/src/models/NotificationPreference.js`): `user` (unique), `emailEnabled` (default `true`), `categories` (`connections`, `learning`, `messages` [email-only], `system`).
  - `Conversation.reads[].lastEmailedAt`: tracks DM unread reminder cooldown (`6h`) without modifying core chat message/read flows.
- **Extensible Notification Registry (`server/src/services/notifications/registry.js`):**
  - Later modules (applications, sessions, admin) register new notification types via `registerNotificationType(type, { category, emailable, buildTitle, buildBody, buildLink, buildEmailSubject?, buildCollapseKey? })` without touching core `notify()` or controller code.
  - Built-in Module 8 types: `connection_request` (collapsed), `connection_accepted`, `skill_verified`, `roadmap_completed`, `room_member_removed` (`emailable: false`). Declined connection requests, study room messages, and DM bell alerts intentionally do NOT create notifications.
- **Delivery Rules, Caps & Sweeper (`server/src/services/notifications/notify.js`, `sweeper.js`):**
  - `notify()` wraps itself in `try/catch` and never fails triggering features; suppresses self-notifications, inactive/unverified targets, blocked actors (either direction), and >20 notifications of the same type per user per hour; pushes `notification:new` & `notification:count` to `user:<id>` when `inApp` is enabled.
  - In-process 60-second sweeper (`server/src/services/notifications/sweeper.js`): sends delayed (+2m) notification emails atomically via `findOneAndUpdate`, skips notifications read before +2m, retries up to 3 times (`60s` then `5m` backoff), caps all notification & DM reminder emails at `10` per user per 24 hours, sends unread DM reminders (`10m` unread threshold, `6h` cooldown, skips online users & blocked/disconnected pairs, never includes message text), and attaches RFC 8058 `List-Unsubscribe` + `List-Unsubscribe-Post` headers.
  - Security emails (email verification, password reset, password changed) bypass all notification preferences and unsubscribe.
  - **Single-Instance Limitation:** The sweeper runs in-process on the API server; on multi-instance setups or Render free-tier instances during sleep, delayed emails run while the single instance is awake.
- **Endpoints (`/api/notifications`):**
  - Public: `POST /api/notifications/unsubscribe` (rate-limited, signed token, sets `emailEnabled: false`, generic non-enumerable error).
  - Protected + Verified: `GET /`, `GET /unread-count`, `PATCH /:id/read`, `POST /read-all`, `DELETE /:id`, `DELETE /?read=true`, `GET /preferences`, `PUT /preferences`.

---

## Team Projects & Collaborative Kanban Boards (Module 9)

- **No New Environment Variables:** Reuses Socket.io (`CLIENT_URL`, `JWT_SECRET`), Module 7 `Room`, and Module 8 notifications registry (`registerNotificationType`).
- **Data Models:**
  - `Project` (`server/src/models/Project.js`): `title` (3–80), `description` (max 1000), `status` (`active | completed | archived`), `visibility` (`private | public`), `owner` (ref `User`), `members` (`[{ user, role: 'owner' | 'member', joinedAt }]`), `lookingFor` (max 8 normalized skill strings, max 40 chars), `maxMembers` (2–20, default 8), `chatRoom` (ref `Room`), `taskCounter`, `version`, `completedAt`, timestamps. Indexes: `{ 'members.user': 1, status: 1 }`, `{ visibility: 1, status: 1, updatedAt: -1 }`, `{ lookingFor: 1 }`, `{ owner: 1, status: 1 }`, text index `{ title: 'text', description: 'text' }`.
  - `Task` (`server/src/models/Task.js`): `project`, `number` (atomic sequential `#1, #2...` via `$inc` on `Project.taskCounter`), `title` (2–120), `description` (max 1000), fixed `column` (`todo | in_progress | review | done`), `position` (floating-point order, step `1024`, bulk column rebalance when gap `<= 0.001`), `priority` (`low | medium | high`), `assignee` (ref `User` or `null`, must be project member), `labels` (max 5, max 24 chars), `dueDate`, `createdBy`, `completedAt` (set entering `done`, cleared leaving `done`), `version` (optimistic concurrency control), timestamps. Indexes: `{ project: 1, column: 1, position: 1 }`, `{ assignee: 1, column: 1, dueDate: 1 }`, unique `{ project: 1, number: 1 }`.
  - `ProjectInvite` (`server/src/models/ProjectInvite.js`): `project`, `user`, `kind` (`invite | request`), `invitedBy`, `message` (max 300), `status` (`pending | accepted | declined | cancelled`), `respondedAt`, `declinedAt`, timestamps. Indexes: partial unique `{ project: 1, user: 1 }` (`status === 'pending'`), `{ user: 1, status: 1 }`, `{ project: 1, status: 1, kind: 1, createdAt: -1 }`.
  - `Room.linkedProject` (`server/src/models/Room.js`): sparse ref linking each project's private `Room` back to its `Project`.
- **Caps, Rate Limits & Concurrency Guards (`server/src/config/projects.js`):**
  - Max `5` active owned projects per user (`completed` and `archived` excluded); max `10` active member projects per user; max `5` created projects per 24 hours per user; max `200` tasks per project; max `3` pending join requests per user; `7`-day decline cooldown before re-requesting the same project.
  - Project edits (`PATCH /api/projects/:id`), task edits (`PATCH /api/projects/:id/tasks/:taskId`), and task moves (`POST /api/projects/:id/tasks/:taskId/move`) require optimistic `version` matching (`409 VERSION_CONFLICT` with `details.latest`).
  - `acceptProjectInvite` claims the invite atomically and uses an atomic `$expr: { $lt: [{ $size: '$members' }, '$maxMembers'] }` push with status rollback so concurrent accepts for the final slot cannot exceed `maxMembers`.
- **Linked Chat Room Sync & Blocking Exception:**
  - Creating a project automatically creates a private linked `Room` (`linkedProject` set); project updates (`title` clamped to 60 chars, `maxMembers`), membership joins/leaves/removals, ownership transfer, archiving, restoring, and deletion sync automatically to that `Room`.
  - Standalone Module 7 room mutators (`PATCH`, `leave`, `removeMember`, `transfer`, `delete`, `regenerateInviteCode`, standalone `join` / `joinByCode`) return `409 LINKED_ROOM_LOCKED` on project-linked rooms.
  - `blockService.js` skips rooms with `linkedProject !== null` so blocking between team members never auto-removes them from the project or linked chat room; `GET /api/projects/:id` surfaces `hasBlockConflicts` / `hasBlockWarning` only to the project owner.
- **Notifications (Module 8 Registry Extensions):**
  - Registered under category `connections`: `project_invite`, `project_join_request`, `project_request_accepted`, `project_task_assigned` (`emailable: true`, skipped on self-assignment), and `project_member_removed` (`emailable: false`, in-app only).
- **REST Endpoints (`/api/projects`, all protected + email-verified):**
  - `GET /mine`, `GET /explore`, `GET /invitations`, `GET /my-tasks`, `POST /`, `GET /:id`, `PATCH /:id`, `POST /:id/status`, `POST /:id/transfer`, `POST /:id/leave`, `DELETE /:id/members/:userId`, `DELETE /:id` (requires exact `confirmTitle`).
  - `POST /:id/requests`, `POST /:id/invites` (accepted connection required), `GET /:id/pending`, `POST /invites/:inviteId/accept`, `POST /invites/:inviteId/decline`, `POST /invites/:inviteId/cancel`.
  - `POST /:id/tasks`, `PATCH /:id/tasks/:taskId`, `POST /:id/tasks/:taskId/move`, `DELETE /:id/tasks/:taskId`.
- **Socket.io Channel (`project:<projectId>`):**
  - **Client → Server (with ack):** `project:join`, `project:leave`.
  - **Server → Client:** `task:created`, `task:updated`, `task:moved`, `task:deleted`, `project:updated`, `project:removed` (forces socket channel leave on archive/delete/leave/kick), `member:joined`, `member:left`.

---

## Resume Upload, ATS Checks & AI Analysis (Module 10)

- **No New Environment Variables:** Reuses existing Cloudinary (`CLOUDINARY_*`) and Gemini (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`) environment variables.
- **Privacy & Storage Model:**
  - Raw resume files are stored on Cloudinary as `resource_type: 'raw'`, `type: 'authenticated'` under `skillsync/resumes/<32-hex>.<ext>` with no permanent public URL stored or exposed; downloads use short-lived server-generated signed URLs (`300s` TTL via `private_download_url`).
  - Extracted resume text is **never** stored in MongoDB (`Resume` stores only SHA-256 `textHash` and `textLength`). When analyzing, the server fetches the authenticated file into memory, extracts text, runs deterministic checks, scrubs PII (`[EMAIL]`, `[PHONE]`, `[URL]`, `[ADDRESS]`) via regex, wraps truncated text (`<= 18,000` chars) in `<resume_text>...</resume_text>` delimiters treated strictly as untrusted data, and sends zero account PII (`name`, `email`, `userId`) to Gemini.
- **Data Models (Foundation for Module 11 Job Matching):**
  - `Resume` (`server/src/models/Resume.js`): `user`, `label` (max 80), `file` (`{ publicId, url: '', originalName, mimeType, sizeBytes, pageCount }`), `textHash` (SHA-256 of normalized extracted text), `textLength`, `isPrimary` (partial unique `{ user: 1 }` where `isPrimary === true`), `status` (`uploaded | analyzing | analyzed | failed`), `failureCode`, `analysisVersion`, `reanalysisTimestamps`, timestamps. Indexes: `{ user: 1, createdAt: -1 }`, `{ user: 1, textHash: 1 }`.
  - `ResumeAnalysis` (`server/src/models/ResumeAnalysis.js`): `resume` (unique ref `Resume`), `user`, `model`, `promptVersion`, `summary` (max 400), `experienceLevel` (`student | entry | mid | senior`), `yearsOfExperience` (`0–50` or `null`), `detectedSkills` (max 40 `{ name, key, category: 'technical' | 'tool' | 'soft' | 'language', evidence (<= 12 words), confidence: 'low' | 'medium' | 'high' }`), `strengths` (max 6), `gaps` (max 6), `suggestedRoles` (max 6 `{ title, fitReason }`), `improvementTips` (max 8 `{ section, tip, priority }`), `atsChecks` (`{ hasContactInfo, hasSkillsSection, hasEducation, hasExperienceOrProjects, lengthAssessment: 'too_short' | 'good' | 'too_long', hasQuantifiedAchievements }`), `importedSkillKeys`, `createdAt`, `updatedAt`. Index: `{ user: 1, createdAt: -1 }`.
- **Validation, Parsing, Limits & Failure Safety (`server/src/config/resumes.js`, `server/src/services/resume/`):**
  - Accepts PDF and DOCX only (legacy `.doc` rejected), max `5 MB`, verified by `file-type` magic bytes, max `3` resumes per user (`409 RESUME_LIMIT_REACHED`), duplicate `textHash` per user (`409 DUPLICATE_RESUME`).
  - Text extraction via `pdf-parse` v2 (`PDFParse` with `isEvalSupported: false`, max `10` PDF pages) and `mammoth`, `20s` parse timeout (`422 PARSE_TIMEOUT`), enforces `200..30,000` normalized characters (`422 TEXT_TOO_SHORT` noting OCR is unsupported; `422 FILE_TOO_LONG`).
  - Upload rate limits: `5/hour/user` and `15/day/user`. Analysis: atomic `analyzing` claim (`409 ANALYSIS_IN_PROGRESS`), `5/day` per-resume re-analysis cap, `60s` total analysis timeout, `isResume: false` -> `422 NOT_A_RESUME` (no retry), invalid AI JSON -> 1 automatic retry before `503 AI_UNAVAILABLE`, and guaranteed `finally` transition out of `analyzing` to `analyzed` or `failed`.
  - Skill import (`POST /api/resumes/:id/import-skills`): restricts to `detectedSkills` keys of that analysis (`<= 15` per request), defaults new skills to `beginner` (or requested `beginner | intermediate | advanced`), **never** sets `verified: true`, skips already-present profile skills (preserving existing `verified: true`), and enforces the `25`-skill profile limit (`422 PROFILE_SKILL_CAP`).
- **Endpoints (`/api/resumes`, all protected + email-verified, owner-only `404`):**
  - `GET /api/resumes`, `POST /api/resumes`, `GET /api/resumes/primary-summary`, `GET /api/resumes/:id`, `PATCH /api/resumes/:id`, `DELETE /api/resumes/:id`, `POST /api/resumes/:id/analyze`, `GET /api/resumes/:id/download-url`, `POST /api/resumes/:id/import-skills`.

---

## Live Job Discovery, Fit Scoring & Saved Jobs (Module 11)

- **Environment Variables (`server/src/config/env.js`, `server/src/config/jobs.js`):**
  - `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` (required in production, fail fast; missing keys return `503 SERVICE_NOT_CONFIGURED` in non-production—never sample/invented jobs), `ADZUNA_DEFAULT_COUNTRY` (default `in`), `ADZUNA_TIMEOUT_MS` (default `10000`).
  - Supported countries, currency symbols, weights, limits, and TTL constants live centrally in `server/src/config/jobs.js`.
- **Adzuna Attribution, Sanitization & URL Safety (`server/src/services/jobs/adzunaClient.js`):**
  - Attaches `app_id` and `app_key` strictly server-side, redacts credentials from all logs and error messages, enforces `ADZUNA_TIMEOUT_MS` via `AbortController` with 2 retries on `429`/5xx/network errors, decodes HTML entities and strips tags for `snippet` (max 1500 chars), drops items missing `id`, `title`, or valid `https:` `redirect_url`, and renders apply/attribution links solely as `<a target="_blank" rel="noopener noreferrer nofollow">`.
  - Every job discovery tab (`For you`, `Search`, `Saved`) and detail drawer displays visible **"Jobs by Adzuna"** attribution linking to `https://www.adzuna.com`.
- **Data Models, TTLs & Quotas:**
  - `JobListing` (`server/src/models/JobListing.js`): stores normalized Adzuna jobs (`source`, `country`, `externalId` unique) with a **3-day TTL** (`expiresAt`, `expireAfterSeconds: 0`). Expired/missing listings return `404 JOB_EXPIRED`.
  - `JobSearchCache` (`server/src/models/JobSearchCache.js`): SHA-256 query key (`q`, `country`, `location`, `page`, `sort`, `contract`), **15-minute TTL** (`expireAfterSeconds: 900`). Cache hits serve fresh per-user fit scores and never touch Adzuna or the daily quota.
  - `JobDailyQuota` (`server/src/models/JobDailyQuota.js`): persists global daily live Adzuna call counts in MongoDB (`JOB_DAILY_QUOTA_CEILING = 250`); once exhausted, uncached calls return `503 JOBS_QUOTA` while cached searches continue working. `GET /api/jobs/search` is also rate-limited to `30/hour/user`.
  - `SavedJob` (`server/src/models/SavedJob.js`): `user`, `job` (nullable ref), `source`, `country`, `externalId` (unique per user), `savedAt`, max `100` saved jobs per user (`409 SAVED_LIMIT_REACHED`), and a durable `snapshot` (`{ source, country, externalId, title, company, location, snippet, category, contractType, contractTime, salaryMin, salaryMax, salaryIsPredicted, currency, redirectUrl, postedAt }`) preserved beyond the 3-day `JobListing` TTL and designed as the foundation for Module 12 application tracking.
  - `JobPreference` (`server/src/models/JobPreference.js`): per-user `{ country, location, roles }`.
  - `JobFitInsight` (`server/src/models/JobFitInsight.js`): caches per-user, per-job AI fit explanations with a **7-day TTL** (`expiresAt`, `expireAfterSeconds: 0`) and enforces a `10/day/user` AI explanation quota.
- **Deterministic Fit Scoring (`server/src/services/jobs/fit.js`):**
  - Pure skill extraction (`extractJobSkills`, max 20 skills) uses boundary-safe matching against `Skill` catalog terms in `title + snippet` (snippets are Adzuna previews).
  - Weighted score (100 pts): **Skills (70)** (`verified: 1.0`, `profile: 0.8`, `resume-only: 0.6`), **Title & Role overlap (20)** (`suggestedRoles`, `headline`, `learningGoals`, title skill hits), and **Level fit (10)**. Marks `confidence: "low"` if `< 2` recognizable skills appear in the preview, and returns `{ score: null, needsProfile: true }` when the user has neither profile skills nor a resume analysis.
- **AI Fit Explanation Privacy & Cross-Module Bridges (`server/src/services/jobs/fitAiService.js`):**
  - Generated on demand (`POST /api/jobs/:id/explain`) via Module 4 `geminiClient`, sending strictly untrusted `<job_text>{ title, snippet }</job_text>` + non-PII skill/level context (zero names, emails, user IDs, or full resume text), falling back cleanly to deterministic breakdown copy (`insightSource: 'template'`) on any AI failure.
  - Missing skills bridge directly to `/roadmaps?goal=...` and matched unverified profile skills link directly to `/assessments?skill=<key>`.
- **Endpoints (`/api/jobs`, all protected + email-verified):**
  - `GET /api/jobs/search`, `GET /api/jobs/suggested` (supports `?cacheOnly=1` for the Dashboard `"Jobs for you"` card), `GET /api/jobs/saved`, `POST /api/jobs/saved`, `DELETE /api/jobs/saved/:savedId`, `GET /api/jobs/preferences`, `PUT /api/jobs/preferences`, `GET /api/jobs/:id`, `POST /api/jobs/:id/explain`.

---

## Application Tracker & Mentor Opportunities (Module 12)

- **No New Environment Variables:** Reuses Module 8 notifications, Module 10 `Resume` / Cloudinary signed download URLs, and Module 11 `SavedJob` / `JobListing` / deterministic `scoreJob`.
- **Data Models:**
  - `Opportunity` (`server/src/models/Opportunity.js`): `poster` (verified `mentor`), `title` (5–120), `organization` (max 120), `description` (max 4000 plain text), `type` (`internship | part_time | contract | full_time | project | referral`), `workMode` (`remote | hybrid | onsite`), `location` (required when not `remote`), `requiredSkills` (max 10), `experienceLevel` (`student | entry | mid | senior`), `stipendMin`, `stipendMax`, `currency` (3-letter ISO), `applyDeadline`, `openings` (1–50), `status` (`draft | open | closed | filled | removed`), `applicantCount`, `version` (optimistic edit check), `closedAt`, timestamps.
  - `Application` (`server/src/models/Application.js`): unified model for `kind: 'tracked' | 'opportunity'`.
    - `tracked` status pipeline: `saved | applied | interviewing | offer | rejected | withdrawn` (kanban drag/drop or move menu; `appliedAt` stamped first time entering `applied`; duplicate Adzuna `externalId` guarded via partial unique index `{ applicant, 'job.source', 'job.country', 'job.externalId' }`).
    - `opportunity` status pipeline: `submitted | under_review | shortlisted | interview | offered | rejected | withdrawn` (forward-only poster transitions; `withdrawn` allowed anytime before `offered | rejected | withdrawn`; partial unique index prevents concurrent duplicate active applications per `{ applicant, opportunity }`).
    - `profileSnapshot` (`{ name, headline, education, skills, links }`): frozen at apply time; never exposes email or private settings.
    - `posterNotes` (max 1000): private to opportunity poster; stripped from all applicant views, notifications, and email bodies.
  - `Report` (`server/src/models/Report.js`): `reporter`, `targetType: 'opportunity'`, `targetId`, `reason` (`spam | misleading | inappropriate | other`), `details` (max 300), `status` (`open | reviewed`), unique `{ reporter: 1, targetId: 1 }` and `5`/day cap.
  - `ResumeAccessLog` (`server/src/models/ResumeAccessLog.js`): audit trail (`application`, `opportunity`, `resume`, `accessedBy`, `accessedAt`) recorded on each 5-minute signed URL download request.
- **Posting Guards, Quotas & Privacy Rules (`server/src/config/opportunities.js`):**
  - Only verified mentors with `headline`, `bio`, and `mentor.expertise` can create opportunities (`5` max concurrent `open`, `5`/day creation cap). Text rejects payment/fee keywords (`422 PAYMENT_NOT_ALLOWED`), `> 3` URLs (`422 TOO_MANY_URLS`), and known URL shorteners (`422 SHORTENED_URL_NOT_ALLOWED`).
  - Only `learner` accounts can apply to open non-expired opportunities from non-blocked, non-self mentors (`15`/day cap, `40` active cap).
  - Posters see ONLY `profileSnapshot`, `coverNote`, `hasResume`, status/history, and their own `posterNotes`—never applicant `email`, `ResumeAnalysis`, extracted resume text, or other applications.
  - Resume download URLs (300s Cloudinary signed URLs) are immediately revoked (`403 RESUME_ACCESS_REVOKED`) once an application becomes `withdrawn` or `rejected`.
- **Notifications (Module 8 Category `applications`):**
  - Registered types: `opportunity_application_received` (collapses by `opp_app:<opportunityId>`), `application_status_changed` (email-capable, never includes `posterNotes`), `opportunity_closed` (`emailable: false`, in-app only).
- **Endpoints (all protected + email-verified):**
  - `/api/opportunities`: `GET /`, `GET /mine`, `POST /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `POST /:id/report`, `POST /:id/apply`, `GET /:id/applicants`.
  - `/api/applications`: `GET /summary`, `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /:id/withdraw`, `PATCH /:id/status`, `PATCH /:id/notes`, `GET /:id/resume-url`.

---

## Mentoring Availability, 1-on-1 Sessions & Reminders (Module 13)

- **No New Environment Variables:** Reuses Module 2/8 email service (`BREVO_API_KEY`, `EMAIL_PROVIDER`, `EMAIL_FROM_*`), `CLIENT_URL`, and `luxon` for server-side IANA/DST calculations.
- **Time Model Rules (`server/src/utils/sessionTime.js`, `client/src/utils/sessionTime.js`):**
  - **UTC Storage:** All session instants (`startsAt`, `endsAt`, `confirmedAt`, `completedAt`, `reminders.*`) are stored as UTC `Date` values in MongoDB and exchanged as UTC ISO-8601 strings.
  - **Mentor Wall-Clock Rules:** Weekly availability rules (`weekday` `0..6`, `startMinute`, `endMinute` in 15-minute increments) and blocked date exceptions (`YYYY-MM-DD`) are defined in the mentor's IANA `profile.timezone` (`isValidIanaZone` rejects fixed offsets).
  - **DST-Safe Expansion:** For each local calendar day, rule window bounds are anchored in `mentorTimezone` via the IANA database (`luxon`), then stepped by exact elapsed UTC milliseconds (`sessionMinutes + bufferMinutes`), ensuring exact UTC durations and zero duplicate/skipped instants across spring-forward and fall-back transitions.
  - **Display Timezone:** Learners and mentors always view session times rendered in their own viewer timezone (with timezone name/abbreviation shown, plus mentor local time hint when different) and emails format `startsAt` in each recipient's own `profile.timezone`.
- **Data Models:**
  - `AvailabilityRule` (`server/src/models/AvailabilityRule.js`): `mentor`, `weekday` (`0..6`), `startMinute`, `endMinute` (`0..1440`, 15m steps, `endMinute > startMinute`), `isActive`. Max `20` rules per mentor; same-day overlaps rejected (`422 OVERLAPPING_AVAILABILITY`).
  - `AvailabilityException` (`server/src/models/AvailabilityException.js`): `mentor`, `date` (`YYYY-MM-DD`), `type: 'blocked'`, `note` (max 120); unique `{ mentor: 1, date: 1 }`; past dates rejected (`422 PAST_DATE`).
  - `MentorSettings` (`server/src/models/MentorSettings.js`): `mentor` (unique), `sessionMinutes` (`30 | 45 | 60`), `bufferMinutes` (`0 | 10 | 15 | 30`), `minNoticeHours` (`2 | 6 | 12 | 24 | 48`), `maxDaysAhead` (`7 | 14 | 30`), `maxSessionsPerDay` (`1..8`, default `3`), `meetingLink` (`https://` only), `meetingInstructions` (max 500), `acceptingBookings` (default `true`).
  - `Session` (`server/src/models/Session.js`): `mentor`, `learner`, `connection` (accepted Module 6 `mentorship`), `startsAt`, `endsAt`, `mentorTimezone`, `learnerTimezone`, `topic` (3–120), `agenda` (max 500), `status` (`requested | confirmed | declined | cancelled | completed | no_show`), `meetingLink` (hidden from responses and cleared outside `confirmed`), `cancelReason`, `cancelledBy`, `mentorNote` (max 1000, visible to both after completion), `reminders` (`{ r24hSentAt, r1hSentAt }`), `statusHistory`, `confirmedAt`, `completedAt`, `version`. Partial unique index `{ mentor: 1, startsAt: 1 }` (`uniq_active_mentor_slot`) where `status in ['requested', 'confirmed']` guarantees atomic double-booking protection (`409 SLOT_TAKEN`).
- **Eligibility, Limits & Privacy:**
  - Only `learner` users with an `accepted`, unblocked `mentorship` connection to an active, verified mentor whose `acceptingMentees`, `acceptingBookings`, and IANA `profile.timezone` are valid can book. Mentors cannot book themselves (`422`) or other mentors (`403`).
  - Learner caps: max `3` active upcoming sessions total, max `1` upcoming per mentor, and max `10` session requests per 24 hours.
  - Declined or cancelled sessions free the time slot immediately; learner cancellations `< 2h` before `startsAt` record `lateCancellation: true`. Removing a mentorship connection (`connectionService.js`) or blocking (`blockService.js`) cancels all future active sessions (`cancelReason: 'connection ended'`) and notifies both sides.
  - `GET /api/users/:id` exposes `bookingsOpen` inside `profile.mentor`; `GET /api/sessions/:id/ics` exports RFC 5545 `text/calendar` events (folded at 75 octets with proper escaping) only for `confirmed` session participants (`404` non-participants, `409` unconfirmed).
- **Notifications, Reminders & Sweeper Limitations (`server/src/services/notifications/sweeper.js`):**
  - Category `sessions` added to notification preferences (`inApp` + `email`). Registered types: `session_requested`, `session_confirmed`, `session_declined`, `session_cancelled`, `session_reminder_24h`, `session_reminder_1h`, and `session_completed` (`emailable: false`).
  - `processSessionExpiries`: declines unconfirmed `requested` sessions after `48h` or past `startsAt` (`cancelReason: 'expired'`).
  - `processSessionReminders`: sends 24h reminders in `[startsAt - 24h, startsAt - 23.5h]` (if confirmed `<= startsAt - 24h`) and 1h reminders in `[startsAt - 60m, startsAt - 30m]` using atomic claim updates (`r24hSentAt` / `r1hSentAt`), skipping stale reminders (`> 30m` late), including recipient-timezone timestamps and meeting links, and respecting email preferences + the 10/day cap.
  - `processSessionAutoComplete`: marks confirmed sessions `completed` 14 days after `endsAt` with no mentor note.
  - **Render Free-Tier Sleep Limitation:** Like Module 8 notification emails, session expirations, auto-completions, and 24h/1h reminders run inside the single Node.js sweeper loop (`setInterval`) plus a boot catch-up sweep; reminders skipped >30 minutes due to Render free-tier sleep are intentionally suppressed rather than sent stale.
- **Endpoints (all protected + email-verified):**
  - `/api/mentoring` (mentor only): `GET /settings`, `PUT /settings`, `GET /availability`, `PUT /availability`, `GET /availability/exceptions`, `POST /availability/exceptions`, `DELETE /availability/exceptions/:id`.
  - `/api/sessions`: `GET /summary`, `GET /mentors/bookable`, `GET /mentors/:mentorId/slots`, `POST /`, `GET /`, `GET /:id`, `GET /:id/ics`, `POST /:id/confirm`, `POST /:id/decline`, `POST /:id/cancel`, `POST /:id/complete`, `POST /:id/no-show`.

---

## Global Search, Admin Panel & Live Dashboard (Module 14)

- **Global Search (`GET /api/search`, `protect + requireVerified`, rate limit `60/min/user`):**
  - Query validated with strict Zod (`q` 2–60 chars after control-char stripping, `types` CSV subset of `people,projects,opportunities,roadmaps,saved`, `limit` integer `1..5` defaulting to `5`).
  - Parallel type execution via `Promise.all` with per-type timeout (`1500ms`) and isolated error handling: failed/timed-out types return `{ items: [], partial: true }` without failing the whole request. Regex metacharacters in `q` are escaped (`escapeRegex`) before anchored/bounded substring matching.
  - Strict scoping & privacy: `people` returns active, verified, `isDiscoverable: true` non-admin learners/mentors excluding caller & blocked pairs (never exposing email); `projects` excludes `archived` private projects where caller is not a member; `opportunities` searches `status: 'open'` from active non-blocked mentors; `roadmaps` and `saved` scope strictly to `user: req.user._id`.
- **Admin Panel (`/api/admin/*`, UI `/admin` behind `RoleRoute`):**
  - Mounted before generic errors behind `requireAdminOrNotFound`, returning `404 NOT_FOUND` (`err.code = 'NOT_FOUND'`) to all unauthenticated, invalid-token, unverified, suspended, or non-`admin` requests (never `401` or `403`, never revealing route existence). Admin nav link & Dashboard admin shortcut card render only when `user.role === 'admin'`. Rate limited at `120/min/user`.
  - `AuditLog` (`server/src/models/AuditLog.js`): append-only model (`actor`, `action`, `targetType`, `targetId`, `reason` 10–300 chars, `details`, `createdAt`; no `updatedAt`, no IP stored) with a 365-day TTL index on `createdAt`.
  - **Self-Protection & Privacy:** Admins cannot suspend, reactivate, revoke sessions, or disable mentor status on themselves (`400`) or other admins (`403`). `GET /api/admin/users/:id` returns only safe profile metadata and summary counts—never message bodies, resumes, session notes, or tokens.
  - **Side Effects & Rollback:** Primary state updates pair with `AuditLog.create`; if audit logging fails, primary document fields roll back immediately. Suspending a user increments `tokenVersion`, disconnects live Socket.io sockets (`disconnectUserSockets`), closes open opportunities (`closeOpenOpportunitiesForSuspendedUser`), cancels upcoming requested/confirmed sessions (`cancelUpcomingSessionsForSuspendedUser` notifying counterparts), and sends a plain security notice email (`sendAccountSuspendedNotice`) without reason details. Removing a reported opportunity closes it (`moderationRemovedAt`/`moderationReason`), rejects active applications (`moderation_removed`), and resolves/dismisses matching pending reports cleanly.
  - Endpoints: `GET /overview`, `GET /users`, `GET /users/:id`, `POST /users/:id/suspend`, `POST /users/:id/reactivate`, `POST /users/:id/revoke-sessions`, `POST /users/:id/mentor-status`, `GET /reports`, `GET /reports/:id`, `POST /reports/:id/resolve`, `GET /audit-logs`.
- **Live Dashboard (`/app` -> `client/src/pages/DashboardPage.jsx`):**
  - Hydrates shared store data (`fetchSessionsSummary`, `fetchNotifications`, `fetchConnectionCounts`, `fetchChatSummary`, plus roadmaps, projects, opportunities, applications, and saved jobs) through a concurrency cap of `4`, request deduplication, and zero background polling.
  - Renders one deterministic prioritized Next Step banner (`next confirmed session within 4h` > `pending incoming session requests` > `unread messages` > `next active roadmap milestone` > `latest resume tip` > `complete profile`), responsive 1/2/3-column widget cards capped at 3–5 rows with per-widget skeletons/Retry isolation, a single onboarding checklist on brand-new accounts, and a conditional Admin shortcut card for admins.

---

## Design Tokens Location

- **Source of Truth Tokens:** `client/src/styles/tokens.css`
- **Tailwind Theme Mapping:** `client/src/styles/index.css`
- **Rules:**
  - All colors, radii, spacing steps, shadows, font families, and font sizes are defined as CSS custom properties in `client/src/styles/tokens.css`.
  - Both `dark` (default) and `light` themes share identical token names and meet WCAG AA contrast.
  - No hex color values are permitted anywhere outside `client/src/styles/tokens.css`.
  - Theme selection persists in `localStorage` (`skillsync-ui`) and is applied before first paint in `client/index.html`.

---

## Full Feature List

- **Foundation & Design System:** Express 4 API shell with Zod env validation, Mongoose Atlas connection, security middleware, standardized JSON envelopes, health/readiness endpoints; React 18 SPA with token-driven dual-theme UI library, route registry, `PublicLayout`, `AppLayout`, landing page, and workspace shell.
- **Authentication & Email:** Custom JWT bearer auth with `bcryptjs`, email verification, password reset, security notices via Brevo transactional HTTP API, account lockout, and server-side `tokenVersion` revocation.
- **Profiles, Roles & Avatar:** Learner and Mentor persona switching, editable profiles, skills catalog suggestions, goals, availability grid, HTTPS links, discoverability toggle, Cloudinary avatar uploads, public profile view (`/u/:id`), and account security settings.
- **Skill Assessments & Verified Skills:** Timed/structured skill assessments producing verified skill records on user profiles.
- **AI Roadmaps:** Gemini-powered personalized learning roadmaps with milestones and progress tracking.
- **AI Matching & Connections:** AI-assisted peer and mentor matching plus connection and mentorship request workflows.
- **Real-Time Chat:** Socket.io direct messaging and collaborative study rooms.
- **Notifications:** In-app notification center and email notifications via Brevo.
- **Projects & Kanban:** Collaborative team projects with Kanban boards inside study workflows.
- **Resume Upload & AI Analysis:** Cloudinary resume storage with server-side Gemini analysis and improvement guidance.
- **Jobs & Skill Gap Analysis:** Live job search via Adzuna API with AI fit scoring and skill-gap comparison against verified skills.
- **Applications Tracker & Mentor Opportunities:** Personal application pipeline tracker alongside mentor-posted openings and referrals.
- **Mentor Sessions:** Scheduling, booking, and structured mentorship session management.
- **Global Search, Admin Panel & Live Dashboard:** Cross-platform search, administrative moderation/management tools, and real database-backed dashboard metrics.
- **Hardening & Release:** Landing polish, security/performance hardening, automated tests, API documentation, and Vercel/Render/Atlas deployment configuration.

---

## 15-Module Roadmap

1. **Module 1:** Foundation, design system, and shell _(Done)_
2. **Module 2:** Auth + email _(Done)_
3. **Module 3:** Profiles, roles, and avatar _(Done)_
4. **Module 4:** Skill assessments + verified skills _(Done)_
5. **Module 5:** AI roadmaps _(Done)_
6. **Module 6:** AI matching + connection/mentorship requests _(Done)_
7. **Module 7:** Real-time chat (DM + study rooms) _(Done)_
8. **Module 8:** Notifications (in-app + email) _(Done)_
9. **Module 9:** Projects + Kanban _(Done)_
10. **Module 10:** Resume upload + AI analysis _(Done)_
11. **Module 11:** Jobs (Adzuna, AI fit score, skill gap) _(Done)_
12. **Module 12:** Applications tracker + mentor-posted opportunities _(Done)_
13. **Module 13:** Mentor sessions _(Done)_
14. **Module 14:** Global search + admin panel + real dashboard _(Done)_
15. **Module 15:** Landing polish, hardening, tests, API docs, deployment _(Done)_

---

## Module 15 Final Summary

### Final Environment Variables

- **Server (`server/.env.example`)**: `PORT`, `NODE_ENV`, `MONGO_URI`, `CLIENT_URL`, `LOG_LEVEL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `EMAIL_PROVIDER`, `BREVO_API_KEY`, `EMAIL_FROM_NAME`, `EMAIL_FROM_ADDRESS`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_DEFAULT_COUNTRY`, `ADZUNA_TIMEOUT_MS`, `ENABLE_API_DOCS` (optional, default `false`).
- **Client (`client/.env.example`)**: `VITE_API_URL`, `VITE_SUPPORT_EMAIL` (optional).

### API Route Groups (`/api/*`)

All 22 mounted Express route groups (full generated inventory of 169 operations in `docs/openapi.json`, regenerated via `npm --prefix server run docs:api`):

- `/api/health` — liveness and MongoDB readiness checks
- `/api/auth` — registration, login, logout, email verification, password reset
- `/api/profile` — current user profile, avatar upload/delete, onboarding state (`PATCH /api/profile/onboarding`)
- `/api/dashboard` — concurrency-capped live dashboard summary (`GET /api/dashboard/summary`, 30 req/min/user, per-section timeout & error isolation)
- `/api/skills` — skill catalog/normalization
- `/api/users` — public/peer user profiles
- `/api/assessments` — timed/structured skill assessments and verified skills
- `/api/roadmaps` — Gemini-powered learning roadmaps and milestone progress
- `/api/matches` — AI-assisted peer and mentor matching
- `/api/connections` — connection and mentorship request workflows
- `/api/blocks` — user blocking
- `/api/chat` — direct messages and study/project rooms
- `/api/notifications` — in-app notifications, preferences, and email unsubscribe
- `/api/projects` — team projects and Kanban board collaboration
- `/api/resumes` — resume uploads, parsing, AI analysis, and skill import
- `/api/jobs` — Adzuna live job discovery, fit scoring, skill gaps, saved jobs
- `/api/opportunities` — mentor-posted opportunities and reports
- `/api/applications` — personal application tracker and opportunity applications
- `/api/mentoring` — mentor weekly availability and slot lookup
- `/api/sessions` — 1:1 mentorship bookings, cancellations, and mentor notes
- `/api/search` — global search across people, projects, opportunities, roadmaps, and saved jobs
- `/api/admin` — user management, report moderation, and audit logs
- `/api/docs` — rate-limited Swagger UI (enabled in non-production, gated behind `ENABLE_API_DOCS=true` in production)

### Companion Release Documentation

- `docs/openapi.json` — generated OpenAPI 3.0.3 spec (169 operations, 63 schema gaps)
- `docs/ARCHITECTURE.md` — system architecture, request lifecycle, and Mongoose index summary
- `docs/SECURITY.md` — dependency audit summary, auth/CORS/rate-limit posture, and CSP notes
- `docs/DEPLOYMENT.md` — Atlas, Render, and Vercel deployment steps and smoke-test instructions
- `docs/KNOWN_LIMITATIONS.md` — deferred items, stale comments, and audit/verification caveats
- `docs/UX_AUDIT.md` — typing-bug root-cause audit and regression coverage

---

## Post-Launch Update 1: UX Overhaul

- **Brand Logo & Wordmark:** Tilted orbital globe SVG (`Logo.jsx`) using design tokens only (no gradients), automatic 5-arc simplification below `32px`, `Bodoni Moda` subset wordmark (`SkillSync`), token-matched `favicon.svg` and `theme-color` metas.
- **Typing-Bug Fixes:** Fixed `[open]`-only focus effects in `Overlay.jsx` (`Modal`/`Drawer`), removed mutable `.version`/`.updatedAt` keys in modal/drawer wrappers, enabled `react/no-unstable-nested-components` as an ESLint error, and added Vitest regression coverage.
- **App Shell & Grouped Navigation:** Fixed `100dvh` viewport shell with independent `<main>` scrolling, single `PanelLeft` sidebar toggle, 5-entry grouped accordion navigation (`6` for admins, no `Profile` item), active `?tab=` matching, rolled-up badges, collapsed flyouts, and Claude-style footer user menu.
- **Settings & Redirects:** Dedicated `/settings/:section` (`account`, `notifications`, `appearance`, `privacy`); removed `Account`/`Notifications` tabs from `ProfilePage` with redirects; top-right avatar menu contains only `Profile` and `Settings`; notification email settings link points to `/settings/notifications`. Authenticated `/` redirects to `/dashboard` via `SplashScreen`; `/welcome` renders the landing page with `noindex` and is excluded from `sitemap.xml`.
- **Onboarding & Live Dashboard:** `User.onboarding` (`pending | completed | skipped`, legacy docs default to `completed` with no migration) paired with `PATCH /api/profile/onboarding` and a 5-step resumable/skippable `OnboardingModal` (plus tour-only replay). `GET /api/dashboard/summary` aggregates 9 base sections plus role-gated `mentorDesk`/`admin` in parallel with 4s timeouts, zero Gemini calls, and cached/saved-only jobs.
