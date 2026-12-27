# Codebase Walkthrough

This guide traces how a request moves through **ResolveDesk**, explains the core authorization, SLA, and dashboard logic, and highlights what would need to change at larger scale.

---

## 1. End-to-End Request Trace: Resolving a Ticket

Suppose technician **Farah Nordin** submits the **Resolve ticket** form on `/tickets/27`:

1. **Browser (Client Component):**
   - [TicketActionsPanel](../src/components/tickets/ticket-actions-panel.tsx) submits the `<form action={transitionAction}>` Server Action (or a client calls `POST /api/tickets/27/transition`).
   - Form data includes `targetStatus: "resolved"`, `resolutionComment: "..."`, and `version: 3` (the version rendered when the page loaded).
2. **CSRF & Session Check:**
   - For Server Actions, Next.js verifies the `Origin` / `Host` headers automatically. For JSON API routes, `requireApiMutationContext()` in [src/lib/api-helpers.ts](../src/lib/api-helpers.ts) runs `verifySameOrigin(request)`.
   - `getServerSession()` in [src/lib/session.ts](../src/lib/session.ts) reads the request headers and validates the Better Auth session cookie against the `session` and `user` tables in Neon PostgreSQL.
3. **Input Validation (Zod):**
   - `transitionTicketForUser()` in [src/server/services/ticket-service.ts](../src/server/services/ticket-service.ts) parses the payload with `transitionTicketSchema`. Invalid types or oversized strings fail immediately with `400`.
4. **Atomic Transaction (`db.transaction`) + Authorization + Pure Business Rules:**
   - Inside `db.transaction(async (tx) => { ... })`:
     1. Reads the current `tickets` row by `id`.
     2. Calls `authorize({ user, action: "ticket:transition", ticket, targetStatus: "resolved" })` in [src/lib/authorization.ts](../src/lib/authorization.ts). If a requester called this endpoint, it rejects with `403` (or `404` if it wasn't their ticket).
     3. Calls `validateTransition(existing, input, now)` in [src/lib/transitions.ts](../src/lib/transitions.ts), confirming `existing.status === "in_progress"` and `resolutionComment` is non-empty, and computing `nextResolvedAt = now`.
     4. Executes optimistic-concurrency update:
        `UPDATE tickets SET status = 'resolved', resolved_at = now, updated_at = now, version = version + 1 WHERE id = 27 AND version = 3 RETURNING *`.
        If another technician modified the ticket first (`version` is already `4`), 0 rows return and `TicketServiceError(409)` rolls back the transaction.
     5. Inserts the public resolution comment into `comments` (`is_internal = false`) and inserts two append-only audit rows (`comment_added` and `status_change`) into `ticket_events`.
5. **Revalidation & Response:**
   - `transitionTicketAction` calls `revalidatePath()` on `/tickets/27`, `/tickets`, and `/dashboard`, and the UI re-renders with the new `Resolved` status, `SLA: Met`/`SLA: Missed` badge, comment, and timeline entry.

---

## 2. Authorization Architecture

All permission checks live in one pure function: `authorize()` in [src/lib/authorization.ts](../src/lib/authorization.ts).

- **No silent UI-only gating:** Both Server Components (`page.tsx`), Server Actions (`ticket-actions.ts`), Query functions (`ticket-queries.ts`, `dashboard-queries.ts`), and Route Handlers (`/api/*`) invoke `authorize()`.
- **Existence masking (`404` vs `403`):** When a requester calls `ticket:view`, `ticket:transition`, or `comment:create` on another user's ticket, `authorize()` returns `404 Ticket not found` — identical to a missing ticket ID — so requesters cannot probe which ticket IDs exist.
- **SQL-level internal note isolation:** In [src/server/queries/ticket-queries.ts](../src/server/queries/ticket-queries.ts), `getTicketDetail()` checks `canViewInternalNotes(caller)`. When false, the SQL `WHERE` clauses filter `comments.is_internal = false` and exclude `comment_added` events with `new_value = 'internal'` before rows ever leave PostgreSQL.

---

## 3. Deterministic SLA Logic

[src/lib/sla.ts](../src/lib/sla.ts) keeps every SLA calculation as a pure function taking `now: Date`:

- `calculateDueAt(createdAt, priority)`: adds the fixed 24/7 duration (`P1: 4h`, `P2: 8h`, `P3: 24h`, `P4: 72h`).
- `recalculateDueAt(originalCreatedAt, newPriority)`: always recalculates from `originalCreatedAt`, never from `now`.
- `isBreached(ticket, now)`: strictly `now.getTime() > dueAt.getTime()` for `open` / `in_progress` tickets (`now === dueAt` is **not** breached).
- `isDueSoon(ticket, now)`: unresolved, not breached, and `dueAt - now <= 0.25 * targetMs`.
- `metSla(ticket)`: `resolvedAt.getTime() <= dueAt.getTime()` for resolved/closed tickets.
- Reopening clears `resolved_at` and leaves `due_at` unchanged, while the old resolution event stays permanently in `ticket_events`.

---

## 4. Dashboard Query & `Asia/Kuala_Lumpur` Grouping

`getDashboardMetricsForUser()` in [src/server/queries/dashboard-queries.ts](../src/server/queries/dashboard-queries.ts) authorizes `"dashboard:view"`, selects only the 7 columns needed for aggregation (`id`, `category`, `priority`, `status`, `createdAt`, `dueAt`, `resolvedAt` — omitting descriptions and comments), and passes them to `computeDashboardMetrics()` in [src/lib/dashboard.ts](../src/lib/dashboard.ts):

1. `getDashboardRangeBounds(rangeDays, now)` computes midnight `00:00:00 Asia/Kuala_Lumpur` (`UTC+8`) for `(rangeDays - 1)` days ago and generates exact `YYYY-MM-DD` day keys.
2. `createdInRange` and `createdByCategory` filter by `createdAt >= startUtc && createdAt <= now`.
3. `currentlyUnresolved` and `currentlyBreached` scan all unresolved tickets regardless of range.
4. `slaCompliancePct` and `medianResolutionHours` evaluate tickets with `resolvedAt` in `[startUtc, now]`, returning `null` (rendered as `"No data"`) when the count is zero.

---

## 5. What Would Break at Larger Scale (and Next Steps)

| Area | Current Behavior (Fine for ~200–5,000 tickets) | At 100k+ Tickets / High Concurrency | Recommended Fix |
|---|---|---|---|
| **Dashboard Aggregation** | Fetches 7 columns for all tickets into Node.js and computes metrics in JS | Memory, network egress, and compute grow linearly with total ticket count | Push `COUNT(*) FILTER`, `date_trunc('day', ... AT TIME ZONE 'Asia/Kuala_Lumpur')`, and `percentile_cont(0.5)` into SQL aggregate queries |
| **Pagination** | `OFFSET (page - 1) * pageSize` + `COUNT(*)` | Deep `OFFSET` scans and full-table `COUNT(*)` slow down past ~50k rows | Switch to keyset (cursor) pagination on `(created_at, id)` |
| **Rate Limiting** | Writes to `rate_limit` table in primary Postgres | Adds write amplification and row contention on auth/ticket spikes | Move `secondaryStorage` / rate limits to Upstash Redis |
| **Ticket Search** | `ILIKE '%term%'` on `ticket_number` and `title` | Leading-wildcard `ILIKE` cannot use standard B-tree indexes | Add PostgreSQL `pg_trgm` GIN index or full-text `tsvector` index |
| **Connection Scaling** | WebSocket `Pool` per serverless function invocation | Many concurrent cold instances can hit Neon connection limits | Use `@vercel/functions` `attachDatabasePool` with `pg` on Fluid Compute, or a dedicated Neon read replica for dashboard analytics |
