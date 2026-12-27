# Architecture & Technical Decisions

This document records major technical decisions, the alternatives considered, and the trade-offs made in **ResolveDesk**.

## D1: Database Driver — `drizzle-orm/neon-serverless` (WebSocket) + `pg` over `neon-http`

**Decision:** Use `@neondatabase/serverless` (`Pool` over WebSockets with `ws`) for Neon URLs and `node-postgres` (`pg.Pool`) for standard TCP PostgreSQL (local/CI), inside a unified client in [src/db/index.ts](../src/db/index.ts).

**Alternatives:** `drizzle-orm/neon-http` (stateless fetch per query).

**Trade-off:** `drizzle-orm/neon-http` does **not** support Drizzle's interactive `db.transaction(async (tx) => ...)` because HTTP requests are stateless. ResolveDesk requires atomic multi-step read-check-write transactions (checking `tickets.version`, updating `tickets`, and inserting `ticket_events` and `comments`). WebSocket pooling (`neon-serverless`) supports full interactive ACID transactions while remaining serverless-compatible.

## D2: Rate Limiting — PostgreSQL `rate_limit` Table vs. Redis

**Decision:** Use Better Auth's `storage: "database"` mode and an atomic `INSERT ... ON CONFLICT DO UPDATE` helper ([src/lib/rate-limit.ts](../src/lib/rate-limit.ts)) backed by PostgreSQL.

**Alternatives:** In-memory `Map`, or Upstash Redis.

**Trade-off:** In-memory counters fail across stateless Vercel serverless instances. Upstash Redis offers lower latency but introduces an external service and tight free-tier limits. Reusing the existing Neon Postgres database adds a single fast round-trip per rate-limited write while keeping zero extra paid services or credentials to manage.

## D3: Ticket Numbering — PostgreSQL `SEQUENCE`

**Decision:** Generate `RD-0001`-format ticket numbers using a PostgreSQL `SEQUENCE` (`resolvedesk_ticket_seq`) in the `ticket_number` column `DEFAULT` expression.

**Alternatives:** `MAX(id) + 1` query in application code, or UUIDs.

**Trade-off:** `MAX() + 1` races under concurrent inserts unless locked. PostgreSQL sequences are lock-free, atomic, and collision-free under concurrency. The trade-off is that rolled-back transactions leave gaps in numbering, which is acceptable for helpdesk ticket IDs.

## D4: Concurrency Control — Optimistic Locking (`version`)

**Decision:** Include a `version` integer column on `tickets` and require `WHERE id = $id AND version = $expectedVersion` on mutations, returning `409 Conflict` if 0 rows match.

**Alternatives:** Last-write-wins, or pessimistic row locks (`SELECT ... FOR UPDATE` across user think-time).

**Trade-off:** Optimistic locking prevents two technicians from silently overwriting each other's changes without holding database connections open across HTTP requests. On conflict, the second user must refresh and retry.

## D5: Demo Account Lock — Better Auth `hooks.before` + `getSessionFromCtx`

**Decision:** Disable `changeEmail` and `deleteUser` in Better Auth config and intercept `/change-password`, `/set-password`, `/reset-password`, and `/request-password-reset` in `hooks.before` using `getSessionFromCtx(ctx)`.

**Alternatives:** Only hiding profile settings in the UI.

**Trade-off:** Hiding buttons does not stop direct `POST /api/auth/change-password` requests. Intercepting at the Better Auth middleware layer guarantees demo accounts remain immutable even under direct API calls.

## D6: System Font Stack vs. `next/font/google`

**Decision:** Use system sans-serif and monospace font stacks in [src/app/layout.tsx](../src/app/layout.tsx) and [src/app/globals.css](../src/app/globals.css).

**Alternatives:** `next/font/google` (`Geist` and `Geist Mono`).

**Trade-off:** `next/font/google` fetches font stylesheets over HTTPS during `next build`, which failed in offline/transient-network builds. System font stacks make builds 100% deterministic with zero external network dependencies.

## D7: Package Manager & License — npm + MIT

**Decision:** Use `npm` (bundled with Node.js) and the `MIT` license.

**Trade-off:** `npm` requires zero extra tooling for reviewers cloning the repo; MIT is maximally permissive and standard for portfolio projects.
