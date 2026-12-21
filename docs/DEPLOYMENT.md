# Verity AI — Production Deployment Guide (Phase 6)

## Recommended Hosting Stack (Best Fit for This Monorepo)

| Component | Recommended Host | Estimated Cost | Free/Starter Limits |
|---|---|---|---|
| **Web SPA (`apps/web`)** | **Vercel** or **Cloudflare Pages** | $0 (Hobby) | Unlimited static bandwidth (CF) / 100 GB/mo (Vercel); auto HTTPS |
| **API Server + Worker (`apps/server`)** | **Railway** or **Render** | $5–$14/mo | Run 2 services from the same repo: `node dist/server.js` and `node dist/worker.js` |
| **AI Service (`services/ai`)** | **Railway** or **Render** | $5–$7/mo | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **PostgreSQL 16** | **Neon** (free tier) or **Railway Postgres** | $0–$5/mo | Neon: 0.5 GB storage, auto-backups/branching; Railway: persistent volume |
| **Redis 7 (BullMQ)** | **Upstash Redis** or **Railway Redis** | $0–$3/mo | Upstash free tier: 10k commands/day (note: BullMQ uses blocking commands — Railway Redis is safer for workers) |

> **Estimated Total:** ~$10–$20/mo for reliable always-on API + Worker + AI + DB + Redis (or ~$0–$5/mo for a demo using free tiers where supported).

---

## Required Production Environment Variables

### `apps/server` & Worker
- `NODE_ENV=production`
- `PORT=3001` (or host-assigned `$PORT`)
- `APP_URL=https://your-domain.com`
- `API_URL=https://api.your-domain.com`
- `CORS_ORIGINS=https://your-domain.com`
- `DATABASE_URL=postgresql://...` (SSL mode `require`)
- `REDIS_URL=redis://...` (or `rediss://...` TLS)
- `JWT_ACCESS_SECRET` (random 64-char hex, **never** dev secret)
- `JWT_REFRESH_SECRET` (random 64-char hex)
- `COOKIE_SECRET` (random 64-char hex)
- `AI_SERVICE_TOKEN` (same 64-char secret as `services/ai`)
- `AI_SERVICE_URL=https://ai-internal.your-domain.com` (prefer private network)
- `SEARCH_PROVIDER=serper`
- `SERPER_API_KEY=...` (rotate any key previously shared in chat)
- Optional: `GOOGLE_CLIENT_ID=...` (enables Google Sign-In)
- Optional: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (required for Phone OTP in production)
- Optional SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`

### `services/ai`
- `ENVIRONMENT=production` (disables `/docs` and `/openapi.json`)
- `AI_SERVICE_TOKEN` (matches server)
- `GROQ_API_KEY=...` & `GROQ_MODEL=qwen/qwen3.8-27b`
- Optional fallback/OCR: `GEMINI_API_KEY=...` & `GEMINI_MODEL=gemini-2.0-flash`

### `apps/web`
- `VITE_API_URL=https://api.your-domain.com/api/v1`

---

## Security, HTTPS & Backup Checklist
- [ ] Rotate **all** API keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `SERPER_API_KEY`) before deploying.
- [ ] Generate fresh secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, `AI_SERVICE_TOKEN`) with `openssl rand -hex 32`.
- [ ] Enforce **HTTPS** (automatic on Vercel/Railway/Render) so `httpOnly` + `secure` cookies (`verity_rt`, `verity_rts`) work safely.
- [ ] Keep `services/ai` on a private network (do not expose publicly).
- [ ] Enable daily automated **PostgreSQL backups** (Neon branching / Railway daily snapshots / `pg_dump` cron to S3/R2).
- [ ] Install updated AI deps (`services/ai/requirements.txt` uses `google-genai>=1.0.0` matching `from google import genai`).
- [ ] Verify `GET /api/v1/health` returns `200` and `GET /api/v1/ready` returns `200` after deploy.
- [ ] Verify rate limits (`DAILY_INVESTIGATIONS`, `DAILY_INVESTIGATIONS_PER_IP`, `CHAT_DAILY_MESSAGES`).

---

## Step-by-Step Deployment Commands (When Ready)
1. **Database:** Provision Postgres on Neon/Railway, set `DATABASE_URL`, then run:
   ```bash
   cd apps/server
   npx prisma migrate deploy
   # Or run the additive SQL scripts if using existing FTS columns
   npx prisma db seed
   ```
2. **Backend (Railway/Render):**
   - Build command: `pnpm install --frozen-lockfile && pnpm --filter @verity/shared build && pnpm --filter @verity/server build`
   - API Start: `node apps/server/dist/server.js`
   - Worker Start: `node apps/server/dist/worker.js`
3. **AI Service (Railway/Render):**
   - Root dir: `services/ai`
   - Build: `pip install -r requirements.txt`
   - Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. **Frontend (Vercel):**
   - Root dir: `apps/web`
   - Build: `pnpm --filter @verity/web build`
   - Output dir: `dist`
   - Add SPA rewrite (`/* -> /index.html`).

> **Note:** Ask before deploying — do not run production deploys until secrets are rotated and hosting accounts are connected.
