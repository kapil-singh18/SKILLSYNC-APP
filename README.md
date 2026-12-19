# SkillSync

SkillSync is a full-stack peer learning, mentorship, and career readiness platform built with **Express 4**, **MongoDB/Mongoose**, **Socket.io**, and **React + Vite + Tailwind CSS**.

## Features Implemented (All 15 Modules)

- **Foundation & Design System:** Token-driven light/dark themes, responsive shell, reusable UI primitives, standardized JSON envelopes, health/readiness endpoints.
- **Auth & Email:** JWT bearer auth (`bcryptjs` cost 12), email verification, password reset, security notices via Brevo, login lockout, and `tokenVersion` revocation.
- **Profiles, Roles & Avatars:** Learner/mentor switching, discoverability toggle, HTTPS links, skills catalog suggestions, Cloudinary avatar uploads, public profiles (`/u/:id`).
- **Skill Assessments:** Timed, structured AI-generated assessments that mark verified skills on profiles, with question reporting.
- **AI Roadmaps:** Phased weekly study plans generated via Google Gemini with step completion tracking.
- **AI Matching & Connections:** Peer/mentor matching with clear explanations, dismissals, blocking, and connection/mentorship request workflows.
- **Real-Time Chat & Study Rooms:** Socket.io 1:1 DMs, public/private study rooms, unread counts, and presence.
- **Notifications:** Real-time in-app notification center, preference-controlled email queue, delayed offline DM reminders, 90-day TTL, and one-click unsubscribe.
- **Team Projects & Kanban:** Shared drag-and-drop Kanban boards (`@dnd-kit`), join requests/invitations, optimistic concurrency, and linked team chat rooms.
- **Resume Upload & AI Analysis:** Private PDF/DOCX uploads (Cloudinary, magic-byte validation), contact-detail redaction before Gemini analysis, skill import.
- **Live Job Discovery:** Adzuna search with deterministic fit scoring, skill-gap view, cached on-demand AI fit explanations, and saved job snapshots.
- **Applications & Opportunities:** Personal external application tracker plus mentor-posted internships/projects/referrals with applicant review.
- **Mentor Sessions:** Timezone-aware weekly availability (DST-safe via Luxon), 1:1 bookings, ICS calendar export, 24h/1h reminders, and mentor notes.
- **Global Search, Admin Panel & Live Dashboard:** Debounced scoped search (`/` shortcut), stealth `404` admin panel with append-only 365-day `AuditLog`, and concurrency-capped live dashboard.
- **Production Hardening & Release:** Secret scanning test, router auth-coverage test, graceful shutdown, request timeouts, OpenAPI generation + gated Swagger UI, deployment headers, smoke test, and full documentation.

## Tech Stack

- **Frontend (`client/`):** React, Vite, Tailwind CSS v4, React Router, Zustand, Axios, Socket.io Client, `@dnd-kit`, Lucide React, Zod.
- **Backend (`server/`):** Node.js ESM, Express `4.x`, Mongoose, Socket.io, Zod, Helmet, CORS, Pino, `bcryptjs`, `jsonwebtoken`, Multer, Cloudinary, Brevo HTTP API, `@google/genai`, Adzuna API, Luxon, `pdf-parse`, `mammoth`, `file-type`, `swagger-ui-express`, `zod-to-json-schema`.

## Repository Structure

```text
client/          React SPA (Vite, Tailwind, Vercel config)
server/          Express 4 API, Socket.io server, sweeper, scripts, Jest tests
docs/            PROJECT_SPEC.md, ARCHITECTURE.md, SECURITY.md, DEPLOYMENT.md,
                 KNOWN_LIMITATIONS.md, openapi.json
package.json     Root workspace runner (dev, lint, test, build, check)
```

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   # or per workspace:
   npm --prefix server install && npm --prefix client install
   ```
2. Copy `.env.example` files and fill in your local values:
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
3. Start development servers (API on `:5000`, client on `:3000`):
   ```bash
   npm run dev
   ```

### Key Environment Variables

| Workspace | Variable | Purpose |
| --- | --- | --- |
| Server | `PORT`, `NODE_ENV`, `LOG_LEVEL` | Server binding & logging |
| Server | `MONGO_URI` | MongoDB connection string |
| Server | `CLIENT_URL` | Exact allowed CORS origin (no trailing slash) |
| Server | `JWT_SECRET`, `JWT_EXPIRES_IN` | Bearer token signing (min 32 chars) |
| Server | `EMAIL_PROVIDER`, `BREVO_API_KEY`, `EMAIL_FROM_NAME`, `EMAIL_FROM_ADDRESS` | Transactional email (`brevo` required in prod) |
| Server | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Avatar & resume storage |
| Server | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS` | Server-side AI features |
| Server | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_DEFAULT_COUNTRY`, `ADZUNA_TIMEOUT_MS` | Live job search API |
| Server | `ENABLE_API_DOCS` | Optional (`false` default): enable `/api/docs` in production |
| Server | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used only by `npm --prefix server run seed:admin` |
| Client | `VITE_API_URL` | Backend API base URL ending in `/api` |
| Client | `VITE_SUPPORT_EMAIL` | Optional public mailto contact link in footer |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run server (`:5000`) and client (`:3000`) concurrently |
| `npm run lint` | Run ESLint across both `client/src` and `server/{src,tests,scripts}` |
| `npm test` | Run Jest/Supertest suite against `mongodb-memory-server` |
| `npm run test:client` | Run client Vitest regression and component tests (jsdom) |
| `npm run build` | Build the production client bundle into `client/dist` |
| `npm run check` | Run `lint`, `test`, `test:client`, and `build` in sequence (fails on first error) |
| `npm --prefix server run seed:admin` | Idempotent admin account seed |
| `npm --prefix server run seed:skills` | Idempotent skills catalog seed |
| `npm --prefix server run docs:api` | Regenerate `docs/openapi.json` from router stack & Zod schemas |
| `npm --prefix server run smoke -- <baseUrl>` | Smoke-test a live deployed API |

## Documentation Links

- [Deployment Checklist (Atlas, Render, Vercel)](docs/DEPLOYMENT.md) — set the Render **Health Check Path** to `/api/health`.
- [Security Controls & Audit Summary](docs/SECURITY.md)
- [Architecture & Data Model](docs/ARCHITECTURE.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
- [Project Spec & Route Summary](docs/PROJECT_SPEC.md)
- [Generated OpenAPI Spec](docs/openapi.json)
