# PeerLoop

## What This Is

PeerLoop is a peer-to-peer learning and skill exchange platform for college students, university students, and self-learners. It connects people based on what they can teach and what they want to learn, supporting both reciprocal **Skill Exchange** (teaching each other different skills) and **Study Together** (learning the same subject together), alongside scheduled sessions, real-time messaging, reviews, and gamified progress tracking.

## Core Value

Students can discover genuinely compatible learning partners through a deterministic matching engine, connect, schedule sessions, and exchange knowledge end-to-end inside one reliable full-stack application.

## Requirements

### Validated

(None yet — ship Phase 1+ to validate)

### Active

- [ ] **AUTH**: Supabase Auth integration (email/password signup, login, logout, verification, forgot/reset password, optional Google OAuth), server-side JWT verification, automatic profile initialization
- [ ] **PROF**: Multi-step onboarding flow, editable profile with completion indicator, skills I can teach/want to learn, custom skill suggestions, learning preferences, and availability schedule
- [ ] **MATCH**: Deterministic 0–100 compatibility matching engine (Skill Exchange + Study Partner modes) with human-readable match reasons, pagination, filtering, and no N+1 queries
- [ ] **DISC**: Explore & Discover student marketplace with search, filters, sorting, and pagination
- [ ] **CONN**: Connection request lifecycle (send, accept, reject, cancel, remove) with duplicate prevention and recipient authorization
- [ ] **SESS**: Learning session scheduling, join requests, status transitions, calendar view, timezone-aware timestamps, and participant authorization
- [ ] **MSG**: One-to-one real-time messaging between accepted connections using Supabase Realtime + PostgreSQL persistence with optimistic UI
- [ ] **NOTF**: Real-time in-app notifications with unread badge, dropdown, page, and mark-as-read actions
- [ ] **GAMI**: Server-validated XP transactions, achievements, duplicate-reward prevention, and XP leaderboard
- [ ] **REV**: Post-session 1–5 ratings and reviews with server-side eligibility and average rating calculation
- [ ] **DASH**: Personalized dashboard with real authenticated stats and Recharts learning activity visualizations
- [ ] **DB**: Normalized 18-table PostgreSQL schema (SQLAlchemy 2.0 + Alembic migrations) with UUID keys, indexes, constraints, enums, and Supabase RLS guidance
- [ ] **UI**: Premium minimalist EdTech SaaS UI (indigo/violet accents, light & dark modes, responsive mobile layout, loading/empty/error states, Framer Motion micro-interactions)
- [ ] **SEC**: Production-oriented security (verified JWTs, resource authorization, CORS, rate limiting, strict input validation, zero exposed secrets)
- [ ] **TEST**: Pytest/HTTPX backend suite and Vitest/React Testing Library frontend suite
- [ ] **SEED**: Development-only fictional seed script (20+ students, 30+ skills, sample sessions/connections/reviews)

### Out of Scope

- File attachments in messaging — deferred past initial MVP
- Complex group chat / channels — 1:1 messaging only for MVP
- Storing passwords in the application database — credentials managed exclusively by Supabase Auth
- Hardcoded production stats or fake operational integrations — unconfigured external services must surface honest setup states

## Context

- Portfolio-grade full-stack MVP intended for GitHub, resume, and public deployment (Vercel frontend + Render/Python backend + Supabase PostgreSQL/Auth/Realtime/Storage).
- Target audience: college/university students, self-learners, and beginners in programming, design, business, math, and communication.
- Local dev environment: Windows with Node.js v24.19.0, npm 11.17.0, Python 3.13.3, Git 2.55.0. Docker and local `psql` are not currently installed; deployment configs (`docker-compose.yml`, Alembic, Supabase PostgreSQL) are provided for local Docker or cloud Supabase usage.

## Constraints

- **Tech Stack (Frontend)**: React, Vite, TypeScript, Tailwind CSS, shadcn/ui patterns, Lucide React, Framer Motion, React Router DOM, TanStack Query, Zustand, React Hook Form, Zod, Recharts
- **Tech Stack (Backend)**: Python, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL, RESTful `/api/v1` API, server-side Supabase JWT verification
- **Services**: Supabase Auth, Supabase Realtime, Supabase Storage (via env vars; never expose service-role keys in frontend)
- **Execution**: Strict 7-phase roadmap; verify, test, and document each phase before moving on

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Supabase Auth + JWKS/HS256 server-side JWT verification | Supports modern asymmetric Supabase JWKS keys and legacy HS256 secret without storing passwords in app DB | — Pending |
| Modular FastAPI layered architecture (`endpoints -> services -> repositories -> models`) | Keeps business logic testable and cleanly decoupled from HTTP handlers | — Pending |
| PostgreSQL 18-table schema managed by SQLAlchemy 2.0 + Alembic | Normalized relational integrity, UUID PKs, timezone-aware timestamps, portable migrations | — Pending |
| Tailwind v4 + CSS variable design tokens (light/dark) + shadcn/ui-compatible primitives | Crisp Linear/Notion-inspired minimalist aesthetic with deep indigo/violet accents and zero runtime bloat | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-30 after initialization*
