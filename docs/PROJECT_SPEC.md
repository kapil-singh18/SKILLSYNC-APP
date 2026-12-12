# SkillSync — Project Specification

**Tagline:** Learn together. Grow faster.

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

- **Client:** React 18 + Vite, TailwindCSS, React Router v6 (lazy-loaded routes), Zustand, Axios, `lucide-react`
- **Server:** Node.js 20+, Express 4.x (pinned to 4.x, do NOT upgrade to 5.x), Mongoose, Socket.io (added in Module 7), Zod for validation, `pino` + `pino-http` for logging
- **Database:** MongoDB Atlas
- **Auth:** Custom JWT + `bcryptjs` (Module 2)
- **Email:** Brevo transactional HTTP API (Module 2)
- **AI:** Google Gemini API, server-side only
- **Files:** Cloudinary
- **Jobs Data:** Adzuna API
- **Deploy:** Vercel (client), Render (server), Atlas (db)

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
- **Authentication & Email:** Custom JWT access/refresh auth with `bcryptjs`, email verification, password reset via Brevo transactional HTTP API.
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

1. **Module 1:** Foundation, design system, and shell
2. **Module 2:** Auth + email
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
