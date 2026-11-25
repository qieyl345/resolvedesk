# Decisions

This document records major technical decisions, the alternatives considered, and the trade-offs.

## D1: Package Manager — npm

**Decision:** Use npm (bundled with Node.js).

**Alternatives:** pnpm (faster, stricter), yarn (plug-n-play).

**Trade-off:** npm is universally available and requires no extra installation. pnpm is faster but adds a setup step for reviewers. Since this is a portfolio project that must be easy to clone and run, npm wins on simplicity.

## D2: License — MIT

**Decision:** MIT license.

**Alternatives:** Apache-2.0 (patent grant), unlicensed.

**Trade-off:** MIT is the most permissive and widely recognized. For a portfolio project, it signals openness without complication.

## D3: Rate Limiting — Database Storage

**Decision:** Use Better Auth's built-in `storage: "database"` mode for rate limiting.

**Alternatives:** Upstash Redis (distributed, low-latency), in-memory (per-instance).

**Trade-off:** Redis would be more performant but adds a paid dependency (Upstash free tier is very limited). In-memory counters don't work on serverless (each invocation is a new instance). Database storage adds a small query overhead per rate-limited request but works reliably on Vercel serverless with Neon's pooled connections, and keeps the stack simple.

## D4: Ticket Number Generation — PostgreSQL SEQUENCE

**Decision:** Use a PostgreSQL `SEQUENCE` with `DEFAULT` expression to generate `RD-0001` style ticket numbers.

**Alternatives:** Application-level counter with locking, UUID-based.

**Trade-off:** Sequences are atomic and gap-safe — they never produce duplicates even under concurrent transactions. Gaps (from rolled-back transactions) are acceptable. Application-level counters would need explicit locking. UUIDs aren't human-readable.

## D5: Optimistic Concurrency — Version Column

**Decision:** Add a `version` integer column to tickets. Every update includes `WHERE version = $expected` and increments it.

**Alternatives:** `SELECT FOR UPDATE` (pessimistic locking), last-write-wins.

**Trade-off:** Optimistic concurrency avoids holding database locks during user think-time. It's simpler to implement in a serverless context where connections are short-lived. The downside is that conflicting updates fail and must be retried — acceptable for a helpdesk app with low contention.
