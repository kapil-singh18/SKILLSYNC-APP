# SkillSync

**Learn together. Grow faster.**

SkillSync is a peer learning, mentorship, and career readiness platform built as a monorepo (`/client`, `/server`, `/docs`).

## Structure

- `client/` — React 18 + Vite + TailwindCSS + React Router v6 + Zustand + Axios
- `server/` — Node.js 20+ + Express 4.x + Mongoose + Zod + Pino
- `docs/` — Project specification (`PROJECT_SPEC.md`)

## Environment Setup

1. Copy `server/.env.example` to `server/.env` and provide `MONGO_URI`, `CLIENT_URL`, `PORT`, `NODE_ENV`, and `LOG_LEVEL`.
2. Copy `client/.env.example` to `client/.env` and set `VITE_API_URL`.

## Commands

### Server
```bash
cd server
npm install
npm run dev
npm test
npm run lint
```

### Client
```bash
cd client
npm install
npm run dev
npm run build
npm run lint
```

## Real-time notes

- **CORS (`CLIENT_URL`):** Socket.io restricts cross-origin WebSocket and polling connections strictly to `CLIENT_URL` with `credentials: true`. Ensure `CLIENT_URL` matches your deployed client origin exactly.
- **Single-instance presence:** Socket.io presence counts, per-user socket rate-limit buckets, and typing timers are stored in single-instance process memory (`server/src/services/chat/realtime.js`). Scaling beyond one Node.js instance would require a shared Socket.io Redis adapter and external presence store.
- **Render free tier sleep & reconnection:** On Render's free tier, idle server instances spin down and drop active sockets when sleeping. The client automatically reconnects with exponential backoff, rejoins the active study room channel, and re-fetches recent messages and unread counts on reconnect without duplicating optimistic or persisted messages.
- **Notification email sweeper:** The 60-second background sweeper for delayed notification emails (+2 minutes) and unread direct-message reminders (+10 minutes) runs in-process on a single API server instance (`server/src/services/notifications/sweeper.js`). It assumes a single active instance and only executes while the server is awake (pausing during Render free-tier sleep).

## Deployment

- **Render Health Check Path:** Set the Render **Health Check Path** to `/api/health`.
- **Required Production Job Env Vars (Adzuna):** Configure `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_DEFAULT_COUNTRY` (default `in`), and `ADZUNA_TIMEOUT_MS` (default `10000`) on the server environment so live job discovery starts cleanly in production.
