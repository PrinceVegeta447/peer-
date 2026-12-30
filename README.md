# PeerLoop

> **"Everyone knows something that someone else wants to learn."**

A peer-to-peer learning and skill exchange platform where students discover compatible learning partners, exchange skills, find study buddies, schedule collaborative sessions, message in real time, and track their learning progress.

---

## Problem Statement

Students and self-learners often struggle to find reliable peers who either complement their skills (teaching what they lack while wanting what they know) or share the exact same learning goals and schedule. General social groups and forums are noisy, unstructured, and lack compatibility matching, session scheduling, or accountability.

## Solution

**PeerLoop** combines two learning modes inside one focused platform:

1. **Skill Exchange** — Reciprocal matching between students who can teach each other different skills (e.g., Python ↔ UI/UX Design).
2. **Study Together** — Matching students studying the same subject with compatible availability and learning preferences.

---

## Current Build Status

| Phase | Scope | Status |
|-------|-------|--------|
| **Phase 1** | Foundation, Monorepo Architecture, FastAPI Core, JWT Verification, Supabase Auth Integration, Landing & About Pages | **In Progress / Complete at end of current step** |
| **Phase 2** | 18-Table PostgreSQL Schema, Alembic Migrations, Onboarding Wizard, Profiles & Skills | Planned |
| **Phase 3** | Deterministic 0–100 Matching Engine, Explore Marketplace, Connection Workflow | Planned |
| **Phase 4** | Learning Session Scheduling, Requests & Calendar View | Planned |
| **Phase 5** | Real-Time 1:1 Messaging & Notifications (Supabase Realtime) | Planned |
| **Phase 6** | Gamification (XP & Achievements), Reviews, Leaderboard & Recharts Dashboard | Planned |
| **Phase 7** | Seed Data, Full Test Suites, Security Hardening & Deployment Guides | Planned |

---

## Technology Stack

### Frontend (`frontend/`)
- **Core:** React 19, Vite, TypeScript
- **Styling & UI:** Tailwind CSS v4, shadcn/ui-compatible primitives, Lucide React, Framer Motion
- **Routing & State:** React Router DOM, TanStack Query, Zustand
- **Forms & Validation:** React Hook Form, Zod
- **Charts:** Recharts
- **Auth & Realtime:** `@supabase/supabase-js`

### Backend (`backend/`)
- **Core:** Python 3.13+, FastAPI, Pydantic v2
- **Database:** PostgreSQL (Supabase), SQLAlchemy 2.0, Alembic
- **Security:** Server-side Supabase JWT verification (`JWKS` RS256/ES256 & optional `HS256` secret fallback)

### Infrastructure
- **Frontend:** Vercel
- **Backend:** Render (or any Docker/Python host)
- **Database / Auth / Realtime / Storage:** Supabase

---

## Architecture Overview

```mermaid
flowchart LR
  User["Browser (React + Vite + TS)"] -->|"HTTPS + Bearer JWT"| API["FastAPI Backend (/api/v1)"]
  User -->|"Auth / Realtime / Storage"| Supa["Supabase Platform"]
  API -->|"Verify JWKS / HS256"| Supa
  API -->|"SQLAlchemy 2.0 + Alembic"| DB["Supabase PostgreSQL"]
```

### Folder Structure

```text
Peer/
├── frontend/
│   └── src/
│       ├── components/   # ui, layout, dashboard, profiles, matching, sessions, messaging
│       ├── pages/        # Landing, About, Auth, Authenticated shell pages
│       ├── hooks/
│       ├── services/     # Typed API client & Supabase helpers
│       ├── stores/       # Zustand auth & theme stores
│       ├── types/
│       ├── utils/
│       ├── routes/       # Route definitions & auth/onboarding guards
│       ├── contexts/
│       └── lib/
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/
│   │   ├── core/         # config, security (JWT), dependencies
│   │   ├── db/           # base, session
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── middleware/
│   │   └── main.py
│   ├── alembic/
│   ├── tests/
│   └── requirements.txt
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Local Development Setup

### Prerequisites
- Node.js 20+ and npm 10+
- Python 3.11+ (tested on 3.13)
- A Supabase project (PostgreSQL + Auth + Realtime + Storage), or local PostgreSQL via Docker

### 1. Clone & Configure Environment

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

Fill in your Supabase project URL, anon key, JWKS URL, and PostgreSQL `DATABASE_URL` in the respective `.env` files. **Never place a Supabase `service_role` key in `frontend/.env`.**

### 2. Backend Setup

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Linux / macOS:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

API docs are served at `http://localhost:8000/docs` (Swagger UI) and `http://localhost:8000/redoc`.

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`.

### 4. Using Docker Compose (Optional)

```bash
docker compose up --build
```

---

## Database & Migrations

```bash
cd backend
alembic upgrade head
```

*(Full 18-table schema and initial migration land in Phase 2.)*

---

## Testing

**Backend:**
```bash
cd backend
pytest -v
```

**Frontend:**
```bash
cd frontend
npm run typecheck
npm run build
```

---

## API Overview (Phase 1)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/health` | Public | Service & database configuration health check |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Returns verified Supabase user identity and onboarding state |

---

## Deployment Guide

- **Frontend (Vercel):** Set root directory to `frontend`, build command `npm run build`, output directory `dist`. Configure `VITE_API_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
- **Backend (Render):** Set root directory to `backend`, build command `pip install -r requirements.txt`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Configure `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWKS_URL`, `CORS_ORIGINS`, and `ENVIRONMENT=production`.
- **Database (Supabase):** Provision a project, enable Email Auth (and optional Google OAuth), copy the connection pooler or direct PostgreSQL URI into `DATABASE_URL`, and run `alembic upgrade head`.

---

## Suggested Git Commits (Per Phase)

- `feat(phase-1): initialize monorepo, FastAPI core, JWT auth, and React landing/auth shell`
- `feat(phase-2): add 18-table SQLAlchemy schema, Alembic migration, onboarding, and profiles`
- `feat(phase-3): implement deterministic matching engine, explore marketplace, and connections`
- `feat(phase-4): add learning session scheduling, requests, and calendar view`
- `feat(phase-5): integrate Supabase Realtime messaging and notifications`
- `feat(phase-6): add gamification XP, reviews, leaderboard, and Recharts dashboard`
- `test(phase-7): add seed script, test suites, RLS policies, and deployment polish`

---

## License

MIT © PeerLoop Contributors
