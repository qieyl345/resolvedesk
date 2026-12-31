# ResolveDesk

[![CI](https://github.com/qieyl345/resolvedesk/actions/workflows/ci.yml/badge.svg)](https://github.com/qieyl345/resolvedesk/actions/workflows/ci.yml)

**A role-scoped IT helpdesk web application for tracking support tickets, enforcing SLA targets, and reporting resolution metrics.**

> **Synthetic Data Notice:** All organisations, people, devices, tickets, comments, and credentials in this repository and demo are completely synthetic. Do not enter real personal, company, or confidential information into the demo.

- **Live Demo:** `https://resolvedesk.vercel.app` *(Vercel deployment instructions in [Deployment](#deployment))*

---

## Screenshots

| Landing & Demo Access | Ticket List |
|---|---|
| ![ResolveDesk landing page](public/screenshots/landing.png) | ![ResolveDesk ticket list](public/screenshots/tickets-list.png) |

| Ticket Detail & Timeline | Technician SLA Dashboard |
|---|---|
| ![ResolveDesk ticket detail](public/screenshots/ticket-detail.png) | ![ResolveDesk SLA dashboard](public/screenshots/dashboard.png) |

---

## Problem & Features

Internal IT teams need clear accountability from ticket submission through resolution: staff need visibility into their own requests without seeing internal triage chatter, while technicians need priority-based SLA deadlines, an immutable audit log, and accurate reporting.

**Core features:**
- **Authentication & Demo Access:** Email/password login via Better Auth (`disableSignUp: true`), one-click **"Try as requester"** and **"Try as technician"** demo buttons, and API-level locks preventing password/email/deletion changes on demo accounts.
- **Role-Scoped Ticketing:** Requesters create tickets and view/manage only their own; technicians triage all tickets, assign/reassign, update priorities, write internal notes, and drive status transitions.
- **Deterministic SLA Engine:** 24/7 resolution targets from P1 (4h) to P4 (72h), live `On track` / `Due soon` / `Breached` / `Met` / `Missed` badges (text + color), and automatic recalculation from original `created_at` when priority changes.
- **Audit Trail & Concurrency Safety:** Atomic PostgreSQL transactions write ticket mutations and append-only `ticket_events` together, with optimistic locking (`version`) to prevent silent overwrites.
- **Technician SLA Dashboard & CSV Export:** 7, 30, and 90-day metrics grouped in `Asia/Kuala_Lumpur`, Recharts visualizations, and formula-injection-safe CSV export.

---

## Demo Access

Public sign-up is disabled. Seeded synthetic demo accounts (`DEMO_DATABASE="true"`):

| Name | Email | Password | Role |
|---|---|---|---|
| Amira Zainal | `amira.zainal@resolvedesk.demo` | `DemoUser2026!` | `requester` |
| Daniel Tan | `daniel.tan@resolvedesk.demo` | `DemoUser2026!` | `requester` |
| Farah Nordin | `farah.nordin@resolvedesk.demo` | `DemoUser2026!` | `technician` |
| Kevin Lim | `kevin.lim@resolvedesk.demo` | `DemoUser2026!` | `technician` |

> Demo accounts are locked at the Better Auth middleware layer against password changes, email changes, password resets, and account deletion.

---

## Architecture

```mermaid
flowchart TD
    Browser["Browser (Next.js Client + Recharts)"]
    NextServer["Next.js App Router (Server Components, Server Actions, Route Handlers)"]
    Auth["Better Auth (/api/auth/* + Session Guard)"]
    Authz["Shared Authorization Layer (src/lib/authorization.ts)"]
    Domain["Pure Domain Logic (sla.ts, transitions.ts, dashboard.ts, csv.ts)"]
    Service["Ticket & Query Layer (Zod + Drizzle Transactions + Rate Limiter)"]
    Neon[("Neon PostgreSQL (Pooled Runtime / Direct Migrations)")]

    Browser -->|"HTTPS + Same-Origin Cookie"| NextServer
    NextServer --> Auth
    NextServer --> Authz
    NextServer --> Service
    Service --> Authz
    Service --> Domain
    Auth -->|"Drizzle Adapter + DB Rate Limits"| Neon
    Service -->|"ACID Transactions (neon-serverless)"| Neon
```

---

## Database Schema

```mermaid
erDiagram
    user {
        text id PK
        text name
        text email UK
        boolean emailVerified
        text role "requester | technician"
        boolean isDemoAccount
    }
    session {
        text id PK
        text userId FK
        text token UK
        timestamp expiresAt
    }
    account {
        text id PK
        text userId FK
        text providerId
        text password
    }
    rate_limit {
        text id PK
        text key UK
        integer count
        bigint lastRequest
    }
    tickets {
        serial id PK
        text ticketNumber UK "RD-0001 via Postgres SEQUENCE"
        text title "5-120 chars"
        text description "10-5000 chars"
        text category "Hardware|Software|Network|Printer|Account"
        text priority "P1|P2|P3|P4"
        text status "open|in_progress|resolved|closed"
        text requesterId FK
        text assigneeId FK "nullable"
        timestamp createdAt
        timestamp dueAt
        timestamp resolvedAt "nullable"
        timestamp closedAt "nullable"
        integer version "optimistic concurrency"
    }
    comments {
        serial id PK
        integer ticketId FK
        text authorId FK
        text body
        boolean isInternal
        timestamp createdAt
    }
    ticket_events {
        serial id PK
        integer ticketId FK
        text actorId FK
        text eventType
        text oldValue
        text newValue
        text reason
        timestamp createdAt
    }

    user ||--o{ session : has
    user ||--o{ account : has
    user ||--o{ tickets : requests
    user ||--o{ tickets : assigned
    tickets ||--o{ comments : has
    tickets ||--o{ ticket_events : logs
```

---

## Permissions

Enforced server-side in [src/lib/authorization.ts](src/lib/authorization.ts):

| Action | Requester (own) | Requester (others') | Technician |
|---|---|---|---|
| Create ticket | Allow (`P3`, `open`) | — | Allow (`P3`, `open`) |
| List tickets | Own tickets only | Never returned | All tickets |
| View ticket detail | Allow (public only) | `404 Not Found` | Allow (all + internal) |
| Add public comment (non-closed) | Allow | `404 Not Found` | Allow |
| Add / view internal note | Deny (`403` / SQL excluded) | `404` / SQL excluded | Allow |
| Assign / reassign ticket | Deny (`403`) | Deny (`403`) | Allow (cannot unassign `in_progress`) |
| Change priority | Deny (`403`) | Deny (`403`) | Allow (`open` / `in_progress` only) |
| Start (`open → in_progress`) | Deny (`403`) | Deny (`403`) | Allow (requires assignee) |
| Resolve (`in_progress → resolved`) | Deny (`403`) | Deny (`403`) | Allow (requires public comment) |
| Close (`resolved → closed`) | Allow | `404 Not Found` | Allow |
| Reopen (`resolved → in_progress`) | Allow (requires reason) | `404 Not Found` | Allow (requires reason) |
| View dashboard & export CSV | Deny (`403`) | Deny (`403`) | Allow |

---

## SLA & Dashboard Metric Definitions

- **SLA Clock:** Runs **24/7** with no business-hours pause. All timestamps are stored in **UTC** and displayed/grouped by day in **`Asia/Kuala_Lumpur` (UTC+8)**.
- **Demo Resolution Targets** (stored in [src/lib/constants.ts](src/lib/constants.ts)):
  - **P1 Critical:** 4 hours
  - **P2 High:** 8 hours
  - **P3 Medium:** 24 hours *(default on creation)*
  - **P4 Low:** 72 hours
- **SLA States:**
  - **Breached:** Unresolved (`open` or `in_progress`) and `now > due_at`.
  - **Due soon:** Unresolved, not breached, and `<= 25%` of the target time remains.
  - **Met SLA:** Resolved or closed with `resolved_at <= due_at`.
- **Dashboard Metrics** (range = last `7`, `30`, or `90` MYT calendar days):
  - **Created:** Count of tickets with `created_at` inside the selected MYT range.
  - **Currently Unresolved:** Count of all `open` or `in_progress` tickets right now (not limited by range).
  - **Currently Breached:** Count of all unresolved tickets where `now > due_at` (not limited by range).
  - **SLA Compliance:** Percentage of tickets with `resolved_at` in range that met `due_at`. Displays **`No data`** when there are zero resolved tickets in range.
  - **Median Resolution Time:** Median `resolved_at - created_at` duration for tickets with `resolved_at` in range. Displays **`No data`** when empty.

---

## Local Setup (Fresh Clone)

### Prerequisites
- Node.js 22+ (tested on Node.js v24.19.0) and npm
- A PostgreSQL database (Neon or local Postgres 16)

### Steps

```bash
git clone https://github.com/qieyl345/resolvedesk.git
cd resolvedesk
npm install
cp .env.example .env.local
```

Fill in `.env.local` (for Neon, `neon env pull` populates `DATABASE_URL` and `DATABASE_URL_UNPOOLED`):

```env
DATABASE_URL="postgresql://user:password@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://user:password@ep-xxx.region.aws.neon.tech/neondb?sslmode=require"
BETTER_AUTH_SECRET="<at-least-32-char-random-hex>"
BETTER_AUTH_URL="http://localhost:3000"
DEMO_DATABASE="true"
```

Run migrations, seed the 4 synthetic accounts + 200 tickets, and start the dev server:

```bash
npm run db:migrate
npm run db:reset
npm run dev
```

Open `http://localhost:3000`.

---

## Environment Variables

| Variable | Purpose | Required |
|---|---|---|
| `DATABASE_URL` | Pooled PostgreSQL connection string for app runtime | Yes |
| `DATABASE_URL_UNPOOLED` | Direct (non-pooled) PostgreSQL URL for `drizzle-kit migrate` | Migrations |
| `DATABASE_URL_DIRECT` | Alternate direct URL if not using `neon env pull` | Optional |
| `BETTER_AUTH_SECRET` | Random 32+ char secret for signing Better Auth cookies | Yes |
| `BETTER_AUTH_URL` | Public origin (`http://localhost:3000` locally, Vercel URL in prod) | Yes |
| `DEMO_DATABASE` | Must be `"true"` to allow `db:seed` or `db:reset` to execute | Seed/Reset only |

---

## Test Commands

| Command | Scope |
|---|---|
| `npm run lint` | ESLint across the repository |
| `npm run typecheck` | Strict TypeScript (`tsc --noEmit`) |
| `npm run test:unit` | Vitest unit tests (`tests/unit/*`) |
| `npm run test:integration` | Vitest integration tests against real PostgreSQL (`tests/integration/*`) |
| `npm run test:ci` | All Vitest unit + integration tests |
| `npm run test:e2e` | Playwright E2E suite (Desktop Chrome + Mobile Pixel 5) |
| `npm run build` | Next.js production build |

---

## Deployment

1. **Neon PostgreSQL:** Create a project on [Neon](https://neon.tech) and copy both pooled (`DATABASE_URL`) and direct (`DATABASE_URL_UNPOOLED`) connection strings. Run `npm run db:migrate` and `npm run db:reset` once against the demo branch.
2. **Vercel (Hobby / Non-commercial):** Import the repository in [Vercel](https://vercel.com), set `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (`https://resolvedesk.vercel.app`), and `DEMO_DATABASE="true"`, then deploy.
3. **Daily Demo Reset ([demo-reset.yml](.github/workflows/demo-reset.yml)):** Add GitHub repository secrets `DEMO_DATABASE_URL`, `DEMO_DATABASE_URL_DIRECT`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`.
   - Scheduled cron runs (`0 0 * * *` UTC) on GitHub Actions free tier may be delayed by up to an hour or paused after 60 days of repository inactivity. A manual `workflow_dispatch` trigger is included.

---

## Security Measures

- **Server-side authorization:** Every page, Server Action, and API route enforces `authorize()` from [src/lib/authorization.ts](src/lib/authorization.ts). Requesters receive `404` when requesting another user's ticket, and internal notes/events are excluded in SQL.
- **Demo account protection:** Public sign-up is disabled; Better Auth `hooks.before` blocks password changes, email changes, resets, and user deletion on demo accounts with `403`.
- **Serverless-safe rate limiting:** Better Auth sign-in and custom `ticket:create` / `comment:create` limits persist atomically in PostgreSQL (`rate_limit` table), not in-memory counters.
- **CSRF & HTTP headers:** Better Auth checks origin on auth endpoints; JSON mutation routes call `verifySameOrigin()`; Server Actions use Next.js built-in origin validation; `next.config.ts` sets `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
- **XSS & CSV injection protection:** All user text renders as React plain text; CSV export neutralizes `=`, `+`, `-`, `@`, `\t`, and `\r` formula prefixes (even after leading spaces).
- **No leaked errors or secrets:** Error boundaries omit stack traces; `.env.example` contains placeholders only.

---

## Known Limitations

- **Reopened tickets in reporting:** Reopened tickets clear `resolved_at` and are counted by their current unresolved state; the daily resolved chart uses each ticket's current `resolved_at` rather than counting historical first-time resolutions.
- **Neon free-tier auto-suspend:** Computes suspend after 5 minutes of inactivity, causing a brief (~1–2s) cold start on the first request after idle.
- **Out of scope for v1:** Email notifications, file attachments, real-time WebSocket push updates, multi-organization tenancy, user management UI, and business-hours SLA calendars.
- **DevDependency audit note:** `drizzle-kit` pulls transitive devDependencies (`@esbuild-kit/esm-loader` → `esbuild <=0.24.2`) flagged as moderate severity in `npm audit`; `drizzle-kit` is a CLI dev tool only and is not bundled into the production app.

---

## AI Assistance

This project was built with AI assistance using Google Antigravity (Gemini). The repository owner reviewed the architecture plan, database schema, security rules, milestone outputs, and verification results.

## License

[MIT](LICENSE)
