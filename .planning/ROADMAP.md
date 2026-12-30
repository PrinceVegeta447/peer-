# Roadmap: PeerLoop

**Architecture:** Full-stack monorepo (`frontend/` React+Vite+TS + `backend/` FastAPI+SQLAlchemy 2.0+Alembic + Supabase PostgreSQL/Auth/Realtime/Storage)
**Total Phases:** 7

## Phases

### Phase 1: Foundation, Auth & Landing
**Goal:** Establish monorepo architecture, backend/frontend scaffolding, env configuration, database connection, Supabase Auth integration, JWT verification, protected routes, Landing Page, and About Page.
**Mode:** mvp
**Requirements:** FOUND-01, FOUND-02, FOUND-03, FOUND-04, FOUND-05, LAND-01, AUTH-01, AUTH-02
**Success Criteria:**
1. FastAPI backend starts cleanly, exposes `/health` and `/api/v1/auth/me` (returning 401 without a valid JWT), and logs/handles errors consistently.
2. Frontend compiles with zero TypeScript errors, builds with Vite, supports light/dark mode, and renders polished Landing, About, Login, Register, Forgot Password, and Reset Password pages.
3. Protected routes redirect unauthenticated users to `/login` and authenticated users with incomplete onboarding to `/onboarding`.
4. Supabase Auth integration is cleanly wired via env vars with honest UI messaging when credentials are not configured.

### Phase 2: Database Schema, Onboarding & Profiles
**Goal:** Implement the 18-table normalized SQLAlchemy 2.0 schema with Alembic migrations, multi-step onboarding, editable profiles, skills catalog, and custom skill suggestions.
**Mode:** mvp
**Requirements:** DB-01, PROF-01, PROF-02, SKILL-01
**Success Criteria:**
1. All 18 relational models exist with UUID PKs, FKs, indexes, enums, constraints, and an Alembic initial migration.
2. Authenticated users can complete the 5-step onboarding wizard and edit their profile, skills, and availability.
3. Profile completion indicator reflects real persisted fields.

### Phase 3: Smart Matching, Discovery & Connections
**Goal:** Build the deterministic 0–100 compatibility matching engine, Explore & Discover marketplace, Student Profile view, and full connection request workflow.
**Mode:** mvp
**Requirements:** MATCH-01, MATCH-02, DISC-01, CONN-01
**Success Criteria:**
1. Matching engine computes reciprocal Skill Exchange and Study Partner scores with human-readable match reasons without N+1 queries.
2. Users can search, filter, sort, and paginate students in Explore and Find Learning Partners.
3. Connection requests enforce duplicate prevention and recipient-only accept/reject rules.

### Phase 4: Learning Sessions
**Goal:** Enable students to schedule, invite, request to join, update, cancel, and complete learning sessions with timezone-aware timestamps and authorization.
**Mode:** mvp
**Requirements:** SESS-01, SESS-02, SESS-03
**Success Criteria:**
1. Users can create sessions, invite connections, manage join requests, and transition statuses (`scheduled`, `ongoing`, `completed`, `cancelled`).
2. Only authorized participants can access private session details.
3. Upcoming, past, and calendar-style views render cleanly.

### Phase 5: Real-Time Messaging & Notifications
**Goal:** Implement 1:1 messaging between accepted connections and real-time in-app notifications backed by PostgreSQL and Supabase Realtime.
**Mode:** mvp
**Requirements:** MSG-01, MSG-02, NOTF-01
**Success Criteria:**
1. Only accepted connections can open conversations and send/receive messages; optimistic UI rolls back on failure.
2. Notification bell, unread count, dropdown, and Notifications page update live via Supabase Realtime.

### Phase 6: Gamification, Reviews & Analytics Dashboard
**Goal:** Build server-validated XP rewards, achievements, post-session reviews & ratings, XP leaderboard, personalized dashboard, and learning statistics with Recharts.
**Mode:** mvp
**Requirements:** GAMI-01, REV-01, LEAD-01, DASH-01
**Success Criteria:**
1. XP rewards and achievements are computed strictly server-side with duplicate prevention.
2. Reviews require completed sessions and actual participation, updating backend average ratings.
3. Dashboard and Statistics pages display real user data with Recharts visualizations.

### Phase 7: Testing, Security, Seed Data & Deployment Readiness
**Goal:** Add development seed data, backend & frontend test suites, security hardening (rate limiting, RLS SQL, CORS review), responsive polish, and deployment docs.
**Mode:** mvp
**Requirements:** SEED-01, TEST-01, TEST-02, SEC-01
**Success Criteria:**
1. Seed script populates 20+ fictional students, 30+ skills, and sample relationships clearly marked as demo data.
2. Pytest/HTTPX and Vitest/RTL suites pass for both success and error paths.
3. Deployment guides for Vercel, Render, and Supabase (with RLS policies SQL) are complete.

---
*Last updated: 2026-12-30 after initialization*
