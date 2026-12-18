import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { DEMO_ACCOUNTS, SLA_TARGET_MS } from "@/lib/constants";
import { checkRateLimit } from "@/lib/rate-limit";
import { ticketListQuerySchema } from "@/lib/validators";
import { getTicketDetail, listTickets } from "@/server/queries/ticket-queries";
import { createTicketForUser } from "@/server/services/ticket-service";
import type { SessionUser } from "@/types";
import { resetDemoDatabase } from "../../scripts/reset";
import { ensureTestDatabaseReady, teardownTestDatabase } from "./setup";

const requesterA: SessionUser = {
  ...DEMO_ACCOUNTS[0],
  isDemoAccount: true,
};

const requesterB: SessionUser = {
  ...DEMO_ACCOUNTS[1],
  isDemoAccount: true,
};

const technician: SessionUser = {
  ...DEMO_ACCOUNTS[2],
  isDemoAccount: true,
};

describe("M2 tickets creation, isolation, querying, and concurrency", () => {
  beforeAll(async () => {
    process.env.DEMO_DATABASE = "true";
    await ensureTestDatabaseReady();
    await resetDemoDatabase({ withTickets: false });
  }, 30_000);

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it(
    "sets server-controlled defaults and logs ticket_created atomically",
    async () => {
      const fixedNow = new Date("2026-11-27T01:00:00.000Z");
      const created = await createTicketForUser(
        requesterA,
        {
          title: "Docking station USB-C display flicker",
          description:
            "External monitor disconnects every few minutes when plugged into desk dock.",
          category: "Hardware",
        },
        fixedNow
      );

      expect(created.ticketNumber).toMatch(/^RD-\d{4,}$/);
      expect(created.priority).toBe("P3");
      expect(created.status).toBe("open");
      expect(created.requesterId).toBe(requesterA.id);
      expect(created.assigneeId).toBeNull();
      expect(created.dueAt.getTime()).toBe(
        fixedNow.getTime() + SLA_TARGET_MS.P3
      );

      const events = await db
        .select()
        .from(schema.ticketEvents)
        .where(eq(schema.ticketEvents.ticketId, created.id));
      expect(events).toHaveLength(1);
      expect(events[0].eventType).toBe("ticket_created");
      expect(events[0].actorId).toBe(requesterA.id);
      expect(events[0].newValue).toBe("open");
    },
    30_000
  );

  it(
    "isolates tickets per requester while allowing technicians to view all",
    async () => {
      const ticketA = await createTicketForUser(requesterA, {
        title: "VPN certificate expired on laptop",
        description:
          "Receiving TLS handshake failure when connecting to corporate VPN.",
        category: "Network",
      });
      const ticketB = await createTicketForUser(requesterB, {
        title: "Floor 3 printer paper jam error",
        description:
          "Tray 2 sensor reports a jam even after clearing all paper.",
        category: "Printer",
      });

      const listA = await listTickets(
        requesterA,
        ticketListQuerySchema.parse({})
      );
      expect(listA.items.every((t) => t.requesterId === requesterA.id)).toBe(
        true
      );
      expect(listA.items.some((t) => t.id === ticketB.id)).toBe(false);

      // Requester B gets null (same as nonexistent) for Requester A's ticket
      const bReadsAById = await getTicketDetail(requesterB, ticketA.id);
      const bReadsAByNum = await getTicketDetail(
        requesterB,
        ticketA.ticketNumber
      );
      const missing = await getTicketDetail(requesterB, 999999);
      expect(bReadsAById).toBeNull();
      expect(bReadsAByNum).toBeNull();
      expect(missing).toBeNull();

      // Technician sees both and can filter/paginate
      const listTech = await listTickets(
        technician,
        ticketListQuerySchema.parse({ category: "Printer", pageSize: 1 })
      );
      expect(listTech.items).toHaveLength(1);
      expect(listTech.items[0].id).toBe(ticketB.id);

      const techDetailA = await getTicketDetail(technician, ticketA.id);
      expect(techDetailA?.id).toBe(ticketA.id);
    },
    30_000
  );

  it(
    "generates unique sequential ticket numbers under concurrent creation",
    async () => {
      const created = await Promise.all(
        Array.from({ length: 5 }, (_, idx) =>
          createTicketForUser(requesterA, {
            title: `Concurrent test ticket #${idx + 1}`,
            description:
              "Testing concurrent ticket number generation with PostgreSQL sequence.",
            category: "Software",
          })
        )
      );

      const numbers = created.map((t) => t.ticketNumber);
      const uniqueNumbers = new Set(numbers);
      expect(uniqueNumbers.size).toBe(5);
      for (const num of numbers) {
        expect(num).toMatch(/^RD-\d{4,}$/);
      }
    },
    30_000
  );

  it(
    "enforces serverless Postgres rate limits and resets after window expiry",
    async () => {
      const key = `test:rate:${Date.now()}`;
      const t0 = 1_700_000_000_000;

      const r1 = await checkRateLimit({
        key,
        max: 2,
        windowMs: 60_000,
        nowMs: t0,
      });
      const r2 = await checkRateLimit({
        key,
        max: 2,
        windowMs: 60_000,
        nowMs: t0 + 1000,
      });
      const r3 = await checkRateLimit({
        key,
        max: 2,
        windowMs: 60_000,
        nowMs: t0 + 2000,
      });
      const r4AfterWindow = await checkRateLimit({
        key,
        max: 2,
        windowMs: 60_000,
        nowMs: t0 + 60_001,
      });

      expect(r1.allowed).toBe(true);
      expect(r2.allowed).toBe(true);
      expect(r3.allowed).toBe(false);
      expect(r3.retryAfterSeconds).toBeGreaterThan(0);
      expect(r4AfterWindow.allowed).toBe(true);
    },
    30_000
  );
});
