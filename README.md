# Verity AI

**Tagline:** "Understand the claim. Examine the evidence. Make an informed decision."

An AI-assisted news intelligence and claim-verification workbench.

---

## Quick Start (Development)

### Prerequisites
- Node 22 LTS
- pnpm (`npm install -g pnpm`)
- Docker Desktop (for Postgres, Redis, Mailpit)
- Python 3.12

### 1. Clone and install
```bash
git clone <repo-url>
cd verity-ai
pnpm install
```

### 2. Start infrastructure
```bash
docker compose up -d
# Postgres: localhost:5432
# Redis: localhost:6379
# Mailpit UI: http://localhost:8025
```

### 3. Configure environment
```bash
cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env.local
cp services/ai/.env.example services/ai/.env
# Fill in JWT_ACCESS_SECRET, COOKIE_SECRET, AI_SERVICE_TOKEN (min 32 chars each)
# API keys are human-gated: GEMINI_API_KEY (M5), SERPER_API_KEY (M6)
```

### 4. Run database migrations and seed
```bash
pnpm db:migrate
pnpm db:seed
```

### 5. Start development servers
```bash
pnpm dev
# Web:    http://localhost:5173
# API:    http://localhost:3001
# Health: http://localhost:3001/api/v1/health
```

---

## Available Commands

| Command | Description |
|---|---|
| `pnpm dev` | Start web + server + worker concurrently |
| `pnpm build` | Build all packages |
| `pnpm test` | Run all test suites |
| `pnpm lint` | Lint all packages |
| `pnpm typecheck` | TypeScript check all packages |
| `pnpm db:migrate` | Run Prisma migrations |
| `pnpm db:seed` | Seed database |
| `pnpm db:studio` | Open Prisma Studio |
| `pnpm docker:up` | Start Docker services |
| `pnpm docker:down` | Stop Docker services |

---

## Project Structure

```
verity-ai/
├─ apps/
│  ├─ web/        React 18 + Vite SPA
│  └─ server/     Express API + BullMQ Worker
├─ packages/
│  └─ shared/     Zod schemas, enums, API types
├─ services/
│  └─ ai/         FastAPI AI service (Python 3.12)
├─ docs/          Architecture, PRD, methodology, ADRs
└─ docker-compose.yml
```

---

## Milestone Progress

See [docs/PROGRESS.md](docs/PROGRESS.md) for current status.

---

## Core Stance

Verity AI examines evidence. It is **not** an infallible truth detector. An unfamiliar source, a political viewpoint, an emotional tone, or an AI score is never equated with misinformation.

---

## Documentation

- [PRD](docs/PRD.md) — Product requirements
- [Architecture](docs/architecture.md) — System design and diagrams
- [Methodology](docs/methodology.md) — Evidence-strength computation
- [Progress](docs/PROGRESS.md) — Milestone tracker
- [ADR 001](docs/adr/001-stack.md) — Technology stack decision
