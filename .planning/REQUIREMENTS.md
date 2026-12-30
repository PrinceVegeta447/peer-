# Requirements: PeerLoop

**Defined:** 2026-12-30
**Core Value:** Students can discover genuinely compatible learning partners through a deterministic matching engine, connect, schedule sessions, and exchange knowledge end-to-end inside one reliable full-stack application.

## v1 Requirements

### Phase 1: Foundation, Auth & Landing

- [x] **FOUND-01**: Monorepo structure established (`frontend/`, `backend/`, root docs, `.gitignore`, `.env.example`, `docker-compose.yml`, `LICENSE`)
- [x] **FOUND-02**: FastAPI backend initialized with Pydantic settings, CORS, request logging, centralized exception handling, health endpoint, and `/api/v1` router
- [x] **FOUND-03**: SQLAlchemy 2.0 async/sync database session setup and Alembic environment configured for PostgreSQL
- [x] **FOUND-04**: Server-side Supabase JWT verification (`JWKS` / `HS256`) and `GET /api/v1/auth/me` protected endpoint (never trusts frontend user IDs)
- [x] **FOUND-05**: React + Vite + TypeScript + Tailwind CSS frontend with design tokens, light/dark mode, React Router DOM, TanStack Query, Zustand, and Axios/fetch API client
- [x] **LAND-01**: Polished Landing Page (Hero, How It Works, Features, clearly labeled sample testimonials, Footer) and About PeerLoop page
- [x] **AUTH-01**: Auth UI flows (Login, Registration, Forgot Password, Reset Password, optional Google OAuth button) backed by Supabase Auth client with graceful unconfigured-env handling
- [x] **AUTH-02**: Protected route guards redirecting unauthenticated users to Login and incomplete profiles to Onboarding

### Phase 2: Database Schema, Onboarding & Profiles

- [x] **DB-01**: All 18 normalized SQLAlchemy 2.0 models (UUID PKs, FKs, indexes, unique constraints, enums, timestamps) and initial Alembic migration
- [x] **PROF-01**: Multi-step onboarding flow (Personal Info, Skills I Can Teach, Skills I Want to Learn, Learning Preferences, Preview & Confirm)
- [x] **PROF-02**: Profile CRUD APIs (`GET/PATCH /api/v1/profiles/me`, `GET /api/v1/profiles/{user_id}`), profile completion percentage, and avatar upload integration structure
- [x] **SKILL-01**: Skills catalog, custom skill suggestions, and user skill management APIs (`GET /api/v1/skills`, `POST /api/v1/skills/suggest`, `PUT /api/v1/skills/me`)

### Phase 3: Smart Matching, Discovery & Connections

- [x] **MATCH-01**: Deterministic 0–100 peer matching service (Skill Exchange reciprocal scoring & Study Partner scoring) with match reasons and zero N+1 queries
- [x] **MATCH-02**: Matching APIs (`GET /api/v1/matches`, `GET /api/v1/matches/{user_id}`) with pagination and filters
- [x] **DISC-01**: Explore & Discover student marketplace with search, filters, sorting, pagination, and Student Profile page
- [x] **CONN-01**: Connection request system (send, accept, reject, cancel, remove) with duplicate prevention, recipient auth checks, and notifications

### Phase 4: Learning Sessions

- [x] **SESS-01**: Session CRUD, invite connected users, join requests, accept/reject requests, cancel, and complete APIs
- [x] **SESS-02**: Timezone-aware timestamps, scheduling validation, and participant-only access enforcement
- [x] **SESS-03**: Learning Sessions page (upcoming, past, calendar-style view) and Session Details page

### Phase 5: Real-Time Messaging & Notifications

- [x] **MSG-01**: 1:1 conversations and messages APIs scoped to accepted connections and conversation participants
- [x] **MSG-02**: Supabase Realtime messaging UI with optimistic updates, rollback on failure, read/unread indicators, and empty/error states
- [x] **NOTF-01**: In-app notification APIs and live Supabase Realtime bell, unread count, dropdown, and Notifications page

### Phase 6: Gamification, Reviews & Analytics Dashboard

- [x] **GAMI-01**: Server-validated XP transactions (`+50` complete, `+30` host, `+20` positive review, `+20` complete profile), duplicate prevention, and achievements
- [x] **REV-01**: Post-session 1–5 ratings and reviews with participant/completion checks, duplicate prevention, and server-side average rating
- [x] **LEAD-01**: XP Leaderboard API and page
- [x] **DASH-01**: Personalized Dashboard & My Learning Statistics page using real user data and Recharts visualizations

### Phase 7: Testing, Security, Seed Data & Deployment Readiness

- [x] **SEED-01**: Development-only seed script (20+ fictional students, 30+ skills, sessions, connections, reviews) clearly marked as demo data
- [x] **TEST-01**: Pytest + HTTPX backend tests covering auth, profiles, matching, connections, sessions, XP, and reviews
- [x] **TEST-02**: Vitest + React Testing Library frontend tests covering auth forms, onboarding, matching, connections, and session forms
- [x] **SEC-01**: Security audit (rate limiting, Supabase RLS SQL guide, CORS, secret checks) and responsive polish + deployment docs

## v2 Requirements

- **MSG-V2-01**: File attachments inside messages
- **MSG-V2-02**: Multi-user group study rooms / chat channels
- **NOTF-V2-01**: Email & web push notifications for session reminders
- **VID-V2-01**: Embedded WebRTC video rooms

## Out of Scope

| Feature | Reason |
|---------|--------|
| Custom password storage in app DB | Supabase Auth manages credentials securely |
| File attachments in MVP chat | Explicitly deferred to keep MVP focused |
| Group chat channels in MVP | Explicitly deferred; 1:1 messaging only |
| Fake/hardcoded production analytics | All stats must come from real authenticated backend data |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| FOUND-01, FOUND-02, FOUND-03, FOUND-04, FOUND-05, LAND-01, AUTH-01, AUTH-02 | Phase 1 | Complete |
| DB-01, PROF-01, PROF-02, SKILL-01 | Phase 2 | Complete |
| MATCH-01, MATCH-02, DISC-01, CONN-01 | Phase 3 | Complete |
| SESS-01, SESS-02, SESS-03 | Phase 4 | Complete |
| MSG-01, MSG-02, NOTF-01 | Phase 5 | Complete |
| GAMI-01, REV-01, LEAD-01, DASH-01 | Phase 6 | Complete |
| SEED-01, TEST-01, TEST-02, SEC-01 | Phase 7 | Complete |

**Coverage:**
- v1 requirements: 28 total
- Mapped to phases: 28
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-30*
*Last updated: 2026-12-30 after initialization*
