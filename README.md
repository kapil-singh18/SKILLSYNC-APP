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
