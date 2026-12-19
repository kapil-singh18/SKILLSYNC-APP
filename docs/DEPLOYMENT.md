# SkillSync Deployment Guide

This guide covers deploying SkillSync with **MongoDB Atlas** (database), **Render** (Express 4 API + Socket.io), and **Vercel** (React SPA).

## 1. MongoDB Atlas Setup

1. Create a cluster (M0 free tier works for development/demo projects).
2. Under **Database Access**, create a dedicated database user with read/write permissions scoped to your application database (e.g., `skillsync`) — avoid using an Atlas organization admin user.
3. Under **Network Access**, allow connections from your Render service outbound IPs (or `0.0.0.0/0` only if required by dynamic Render free-tier IPs, paired with a strong random password).
4. Copy the connection string into Render as `MONGO_URI` (ensure the database name is included before `?`).

## 2. External Service Accounts

- **Brevo (Transactional Email):** Create an API key and verify your sender address (`EMAIL_FROM_ADDRESS`). Set `EMAIL_PROVIDER=brevo`.
- **Cloudinary:** Create a cloud account and record `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
- **Google Gemini:** Generate a server-side API key (`GEMINI_API_KEY`).
- **Adzuna:** Register for `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` and confirm your default country code (`ADZUNA_DEFAULT_COUNTRY`, e.g., `in`, `us`, `gb`).

## 3. Render (Backend API + Socket.io)

- **Root Directory:** `server`
- **Build Command:** `npm install`
- **Start Command:** `npm start` (`node src/server.js`)
- **Health Check Path:** `/api/health`
- **Trust Proxy:** Already enabled (`app.set('trust proxy', 1)`).

### Server Environment Variables

Startup fails fast via Zod (`server/src/config/env.js`) if any required production variable is missing or malformed.

| Variable | Required in Prod | Secret | Example Format |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | No | `production` |
| `PORT` | Managed by Render | No | `5000` |
| `MONGO_URI` | Yes | Yes | Atlas connection URI targeting `/skillsync` |
| `CLIENT_URL` | Yes | No | `https://skillsync.vercel.app` (exact origin, no trailing slash) |
| `LOG_LEVEL` | No (`info`) | No | `info` |
| `JWT_SECRET` | Yes (min 32 chars) | Yes | 48+ random URL-safe characters |
| `JWT_EXPIRES_IN` | No (`7d`) | No | `7d` |
| `EMAIL_PROVIDER` | Yes (`brevo`) | No | `brevo` (`console` rejected in production) |
| `BREVO_API_KEY` | Yes | Yes | Brevo transactional API key |
| `EMAIL_FROM_NAME` | No (`SkillSync`) | No | `SkillSync` |
| `EMAIL_FROM_ADDRESS` | Yes | No | `noreply@your-domain.example` |
| `CLOUDINARY_CLOUD_NAME` | Yes | No | `your-cloud-name` |
| `CLOUDINARY_API_KEY` | Yes | Yes | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Yes | Yes | Cloudinary API secret |
| `GEMINI_API_KEY` | Yes | Yes | Gemini API key |
| `GEMINI_MODEL` | No (`gemini-2.5-flash`) | No | `gemini-2.5-flash` |
| `GEMINI_TIMEOUT_MS` | No (`25000`) | No | `25000` |
| `ADZUNA_APP_ID` | Yes | Yes | Adzuna app ID |
| `ADZUNA_APP_KEY` | Yes | Yes | Adzuna app key |
| `ADZUNA_DEFAULT_COUNTRY` | No (`in`) | No | `in` |
| `ADZUNA_TIMEOUT_MS` | No (`10000`) | No | `10000` |
| `ENABLE_API_DOCS` | No (`false`) | No | `false` (set `true` only to expose `/api/docs` in prod) |
| `ADMIN_EMAIL` | Only for `seed:admin` | No | `admin@your-domain.example` |
| `ADMIN_PASSWORD` | Only for `seed:admin` | Yes | Strong password satisfying policy |

## 4. Vercel (Frontend SPA)

- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Rewrite & Security Headers:** Configured in `client/vercel.json`.

### Client Environment Variables

| Variable | Required | Secret | Example Format |
| --- | --- | --- | --- |
| `VITE_API_URL` | Yes | No | `https://your-api.onrender.com/api` (must end in `/api`, no trailing slash) |
| `VITE_SUPPORT_EMAIL` | No | No | `support@your-domain.example` (omit to hide footer Contact link) |

## 5. Initial Seeding (Idempotent Production Scripts)

Run both scripts once against the production database (both are safe to re-run):

```bash
# 1. Seed the skills catalog (also bootstrapped automatically at server start)
npm --prefix server run seed:skills

# 2. Create or update the initial admin account (requires ADMIN_EMAIL & ADMIN_PASSWORD)
npm --prefix server run seed:admin
```

## 6. Post-Deploy Verification & Smoke Test

1. Run the included smoke test against your deployed API URL:
   ```bash
   npm --prefix server run smoke -- https://your-api.onrender.com
   ```
   Confirm all checks print `PASS` (health, readiness, security headers, 401 on protected routes, 404 on admin routes, CORS rejection, malformed JSON, and zero secret/stack leaks).
2. Open your Vercel URL, sign up with a real email, verify the Brevo verification link, test profile/avatar upload, assessment/roadmap generation, job search, and WebSocket chat reconnect.
3. Log in as your seeded admin and verify `/admin` renders while a non-admin account gets redirected and receives `404` on `/api/admin/*`.

## 7. Rollback Procedure

- **Vercel:** Open the **Deployments** tab, select the last healthy deployment, and click **Promote to Production**.
- **Render:** Open **Deploys**, pick the previous known-good deploy, and click **Rollback**. If a schema change occurred, restore from your latest `mongodump` archive before restarting.

## 8. Operational Notes & Free-Tier Mitigations

- **Render Free-Tier Sleep:** Free instances sleep after inactivity. First requests incur cold starts (~20–50s), active Socket.io clients reconnect automatically, and the in-process sweeper pauses (missed session reminders >30m late are intentionally suppressed rather than sent stale). An external uptime pinger hitting `/api/health` is a common mitigation—check the provider's current free-tier terms first.
- **MongoDB Atlas M0 Limits & Backups:** Free M0 clusters have storage/connection limits and no automated continuous backups. Schedule a regular backup routine with `mongodump` to encrypted off-cluster storage:
  ```bash
  mongodump --uri="$MONGO_URI" --archive="skillsync-$(date +%F).gz" --gzip
  ```
- **Brevo Limits:** Free sending tiers impose daily email caps; monitor Brevo deliverability logs and sender domain SPF/DKIM records.
