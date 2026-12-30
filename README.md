# PeerLoop

> **"Everyone knows something that someone else wants to learn."**

A full-stack peer-to-peer learning and skill exchange platform where students discover compatible learning partners, exchange skills reciprocally, find study buddies, schedule collaborative sessions, message in real time, leave peer reviews, and track XP & learning progress.

---

## Problem Statement

Students and self-learners often struggle to find reliable peers who either complement their skills (teaching what they lack while wanting what they know) or share the exact same learning goals and schedule. General social groups and forums lack deterministic matching, structured scheduling, or accountability.

## Solution

**PeerLoop** combines two learning modes inside one focused platform:

1. **Skill Exchange** — Reciprocal 0–100 compatibility matching between students who can teach each other different skills (e.g., `Python ↔ UI/UX Design`).
2. **Study Together** — Matching students learning the same subject with overlapping availability, languages, and study preferences.

---

## Build Status — MVP Complete (Phases 1–7)

| Phase | Scope | Status |
|-------|-------|--------|
| **Phase 1** | Monorepo, FastAPI core, server-side Supabase JWT verification, Landing/About/Auth UI & route guards | ✓ Complete |
| **Phase 2** | Normalized 18-table SQLAlchemy 2.0 schema, Alembic initial migration, 5-step onboarding, profiles & skills | ✓ Complete |
| **Phase 3** | Deterministic 0–100 matching engine (no N+1), Explore marketplace, Student Profile, Connections workflow | ✓ Complete |
| **Phase 4** | Learning session scheduling, private meeting link protection, join requests & monthly calendar view | ✓ Complete |
| **Phase 5** | 1:1 Messaging (optimistic UI + rollback), Notification Bell & feed, Supabase Realtime hooks | ✓ Complete |
| **Phase 6** | Server-validated XP, 6 auto-unlocked achievements, post-session reviews, Leaderboard & Recharts Dashboard | ✓ Complete |
| **Phase 7** | Security headers, rate limiting, Supabase RLS SQL, 24-student demo seed script, Vitest/RTL suite, lazy routes & deploy configs | ✓ Complete |

---

## Technology Stack

### Frontend (`frontend/`)
- React 19, Vite 6, TypeScript 5.8
- Tailwind CSS v4 (light & dark design tokens), shadcn/ui-compatible primitives, Lucide React, Framer Motion
- React Router DOM (route-level code-splitting with `React.lazy`), TanStack Query, Zustand
- React Hook Form, Zod, Recharts, Sonner
- `@supabase/supabase-js` (Auth, Realtime, Storage)
- Vitest + React Testing Library + jsdom

### Backend (`backend/`)
- Python 3.13+, FastAPI, Pydantic v2, pydantic-settings
- SQLAlchemy 2.0, Alembic migrations, PostgreSQL (`psycopg` v3)
- Server-side Supabase JWT verification (`JWKS` RS256/ES256/PS256 & legacy `HS256`)
- Security headers + sliding-window rate-limiting middleware
- Pytest + HTTPX

### Infrastructure
- **Frontend:** Vercel (`frontend/vercel.json`)
- **Backend:** Render (`backend/render.yaml`) or Docker (`docker-compose.yml`)
- **Database / Auth / Realtime / Storage:** Supabase (`backend/supabase/rls_policies.sql`)

---

## Architecture Diagram

```mermaid
flowchart LR
  Browser["React + Vite + TS (Vercel)"] -->|"HTTPS + Bearer JWT"| API["FastAPI REST API (/api/v1)"]
  Browser -->|"Auth / Realtime / Storage"| Supa["Supabase Platform"]
  API -->|"JWKS / HS256 Verification"| Supa
  API -->|"SQLAlchemy 2.0 + Alembic"| PG["Supabase PostgreSQL"]
```

### Database Overview (18 Normalized Tables)

`users` • `profiles` • `skills` • `user_skills` • `availability` • `connection_requests` • `connections` • `sessions` • `session_participants` • `session_requests` • `conversations` • `conversation_participants` • `messages` • `notifications` • `reviews` • `achievements` • `user_achievements` • `xp_transactions`

- UUID primary keys, strict foreign keys & cascades, check constraints, unique idempotency constraints, timezone-aware timestamps, and enums.
- **Zero passwords** stored in the application database — credentials live exclusively in Supabase Auth.

---

## Local Setup

### 1. Environment Variables

**Windows (PowerShell):**
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

**Linux / macOS:**
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Populate `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWKS_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`. **Never expose a Supabase `service_role` key in `frontend/.env`.**

### 2. Backend Setup

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python -m scripts.seed_demo_data   # optional dev-only fictional seed (24 students, 40 skills)
uvicorn app.main:app --reload --port 8000
```

**Linux / macOS:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python -m scripts.seed_demo_data
uvicorn app.main:app --reload --port 8000
```

Swagger UI: `http://localhost:8000/docs` • ReDoc: `http://localhost:8000/redoc`

### 3. Supabase Security Setup (After Migrating)
Run [backend/supabase/rls_policies.sql](backend/supabase/rls_policies.sql) in the Supabase SQL Editor to enable Row Level Security on all 18 tables and Realtime publication on `messages` and `notifications`. Create a public Storage bucket named `avatars` for profile photos.

### 4. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`.

### 5. Docker Compose (Optional)

```bash
docker compose up --build
```

---

## API Endpoint Summary

| Domain | Endpoints |
|--------|-----------|
| Health & Auth | `GET /health`, `GET /api/v1/auth/me` |
| Profiles | `GET/PATCH /api/v1/profiles/me`, `GET /api/v1/profiles/{user_id}` |
| Skills | `GET /api/v1/skills`, `POST /api/v1/skills/suggest`, `PUT /api/v1/skills/me` |
| Matching & Discovery | `GET /api/v1/matches`, `GET /api/v1/matches/{user_id}`, `GET /api/v1/users`, `GET /api/v1/users/search` |
| Connections | `POST /api/v1/connections/request`, `GET /api/v1/connections/requests`, `PATCH /api/v1/connections/requests/{id}`, `GET /api/v1/connections`, `DELETE /api/v1/connections/{id}` |
| Sessions | `POST/GET /api/v1/sessions`, `GET/PATCH /api/v1/sessions/{id}`, `POST /api/v1/sessions/{id}/join`, `PATCH /api/v1/sessions/{id}/requests/{request_id}`, `POST /api/v1/sessions/{id}/complete`, `POST /api/v1/sessions/{id}/cancel` |
| Messaging | `GET /api/v1/conversations`, `POST /api/v1/conversations/with/{peer_id}`, `GET/POST /api/v1/conversations/{id}/messages` |
| Notifications | `GET /api/v1/notifications`, `PATCH /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all` |
| Reviews & Gamification | `POST /api/v1/reviews`, `GET /api/v1/reviews/{user_id}`, `GET /api/v1/leaderboard`, `GET /api/v1/analytics/dashboard` |

---

## Testing

**Backend (Pytest + HTTPX):**
```bash
cd backend
pytest -v
```

**Frontend (Vitest + React Testing Library):**
```bash
cd frontend
npm run test
npm run typecheck
npm run build
```

---

## Deployment Guide

1. **Supabase:** Create project → enable Email Auth (& optional Google OAuth) → run `alembic upgrade head` → run `backend/supabase/rls_policies.sql` → create public `avatars` bucket.
2. **Backend (Render):** Deploy using [backend/render.yaml](backend/render.yaml) → set `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWKS_URL`, `CORS_ORIGINS` (your Vercel URL), and `ENVIRONMENT=production`.
3. **Frontend (Vercel):** Set root directory to `frontend` (includes [frontend/vercel.json](frontend/vercel.json) SPA rewrite) → set `VITE_API_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.

---

## Future Improvements

- File attachments and shared study notes inside conversations
- Small-group study rooms and embedded WebRTC video calls
- Email/web push reminders for upcoming sessions
- Distributed Redis-backed rate limiting for multi-instance deployments

---

## License

MIT © PeerLoop Contributors
