# SkillSync — Project Specification

**Tagline:** Learn together. Grow faster.

---

## Module Status

- **Module 1 (Foundation, design system, and shell):** Done
- **Module 2 (Auth + transactional email):** Done
- **Modules 3–15:** Pending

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

- **Client:** React 18 + Vite, TailwindCSS, React Router v6 (lazy-loaded routes), Zustand, Axios, `lucide-react`, `zod`
- **Server:** Node.js 20+, Express 4.x (pinned to 4.x, do NOT upgrade to 5.x), Mongoose, Socket.io (added in Module 7), Zod for validation, `pino` + `pino-http` for logging, `bcryptjs`, `jsonwebtoken`
- **Database:** MongoDB Atlas
- **Auth:** Custom JWT + `bcryptjs` (Module 2)
- **Email:** Brevo transactional HTTP API (Module 2)
- **AI:** Google Gemini API, server-side only
- **Files:** Cloudinary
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
- **Profiles, Roles & Avatar:** Student, Mentor, and Job Seeker personas; editable profiles, goals, availability, and Cloudinary avatar uploads.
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
3. **Module 3:** Profiles, roles, and avatar
4. **Module 4:** Skill assessments + verified skills
5. **Module 5:** AI roadmaps
6. **Module 6:** AI matching + connection/mentorship requests
7. **Module 7:** Real-time chat (DM + study rooms)
8. **Module 8:** Notifications (in-app + email)
9. **Module 9:** Projects + Kanban
10. **Module 10:** Resume upload + AI analysis
11. **Module 11:** Jobs (Adzuna, AI fit score, skill gap)
12. **Module 12:** Applications tracker + mentor-posted opportunities
13. **Module 13:** Mentor sessions
14. **Module 14:** Global search + admin panel + real dashboard
15. **Module 15:** Landing polish, hardening, tests, API docs, deployment
