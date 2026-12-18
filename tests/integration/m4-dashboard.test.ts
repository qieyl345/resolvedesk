import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { count, sql } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { DEMO_ACCOUNTS } from "@/lib/constants";
import { getDashboardRangeBounds } from "@/lib/dashboard";
import {
  getDashboardMetricsForUser,
  getTicketsForCsvExport,
} from "@/server/queries/dashboard-queries";
import type { SessionUser } from "@/types";
import { resetDemoDatabase } from "../../scripts/reset";
import { seedDemoTickets } from "../../scripts/seed";
import { ensureTestDatabaseReady, teardownTestDatabase } from "./setup";

const requester: SessionUser = { ...DEMO_ACCOUNTS[0], isDemoAccount: true };
const technician: SessionUser = { ...DEMO_ACCOUNTS[2], isDemoAccount: true };

describe("M4 dashboard metrics, SQL cross-check, CSV export, and 200-ticket seed", () => {
  const refNow = new Date("2026-12-01T10:00:00.000Z");

  beforeAll(async () => {
    process.env.DEMO_DATABASE = "true";
    await ensureTestDatabaseReady();
  }, 30_000);

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it(
    "matches hand-calculated metrics and an independent raw SQL query on a fixed dataset",
    async () => {
      await resetDemoDatabase({ withTickets: false });

      // Insert 4 fixed synthetic tickets spanning outside/inside 7d range
      await db.insert(schema.tickets).values([
        {
          // Outside 7d range, open & breached
          title: "Fixed dataset ticket 1",
          description: "Breached P1 ticket created 15 days ago.",
          category: "Network",
          priority: "P1",
          status: "open",
          requesterId: requester.id,
          createdAt: new Date("2026-11-16T00:00:00.000Z"),
          dueAt: new Date("2026-11-16T04:00:00.000Z"),
          resolvedAt: null,
        },
        {
          // Inside 7d range, resolved in 2 hours (met SLA)
          title: "Fixed dataset ticket 2",
          description: "Met P2 ticket resolved in 2 hours.",
          category: "Hardware",
          priority: "P2",
          status: "resolved",
          requesterId: requester.id,
          assigneeId: technician.id,
          createdAt: new Date("2026-11-29T04:00:00.000Z"),
          dueAt: new Date("2026-11-29T12:00:00.000Z"),
          resolvedAt: new Date("2026-11-29T06:00:00.000Z"),
        },
        {
          // Inside 7d range, closed in 10 hours (missed 8h SLA)
          title: "Fixed dataset ticket 3",
          description: "Missed P2 ticket resolved in 10 hours.",
          category: "Printer",
          priority: "P2",
          status: "closed",
          requesterId: requester.id,
          assigneeId: technician.id,
          createdAt: new Date("2026-11-30T00:00:00.000Z"),
          dueAt: new Date("2026-11-30T08:00:00.000Z"),
          resolvedAt: new Date("2026-11-30T10:00:00.000Z"),
          closedAt: new Date("2026-11-30T11:00:00.000Z"),
        },
        {
          // Inside 7d range, in_progress on track
          title: "Fixed dataset ticket 4",
          description: "Active P3 ticket on track.",
          category: "Software",
          priority: "P3",
          status: "in_progress",
          requesterId: requester.id,
          assigneeId: technician.id,
          createdAt: new Date("2026-11-30T17:00:00.000Z"),
          dueAt: new Date("2026-12-01T17:00:00.000Z"),
          resolvedAt: null,
        },
      ]);

      const appMetrics = await getDashboardMetricsForUser(technician, 7, refNow);

      // Independent SQL query using PostgreSQL aggregates + percentile_cont
      const { startUtc, endUtc } = getDashboardRangeBounds(7, refNow);
      const sqlResult = await db.execute<{
        created_in_range: string;
        unresolved_all: string;
        breached_all: string;
        resolved_in_range: string;
        met_in_range: string;
        median_hours: string | null;
      }>(sql`
        SELECT
          COUNT(*) FILTER (WHERE created_at >= ${startUtc} AND created_at <= ${endUtc}) AS created_in_range,
          COUNT(*) FILTER (WHERE status IN ('open', 'in_progress')) AS unresolved_all,
          COUNT(*) FILTER (WHERE status IN ('open', 'in_progress') AND ${refNow} > due_at) AS breached_all,
          COUNT(*) FILTER (WHERE status IN ('resolved', 'closed') AND resolved_at >= ${startUtc} AND resolved_at <= ${endUtc}) AS resolved_in_range,
          COUNT(*) FILTER (WHERE status IN ('resolved', 'closed') AND resolved_at >= ${startUtc} AND resolved_at <= ${endUtc} AND resolved_at <= due_at) AS met_in_range,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600.0)
            FILTER (WHERE status IN ('resolved', 'closed') AND resolved_at >= ${startUtc} AND resolved_at <= ${endUtc}) AS median_hours
        FROM tickets
      `);

      const row = sqlResult.rows[0];
      expect(appMetrics.createdInRange).toBe(Number(row.created_in_range));
      expect(appMetrics.createdInRange).toBe(3);

      expect(appMetrics.currentlyUnresolved).toBe(Number(row.unresolved_all));
      expect(appMetrics.currentlyUnresolved).toBe(2);

      expect(appMetrics.currentlyBreached).toBe(Number(row.breached_all));
      expect(appMetrics.currentlyBreached).toBe(1);

      const sqlPct =
        (Number(row.met_in_range) / Number(row.resolved_in_range)) * 100;
      expect(appMetrics.slaCompliancePct).toBe(Math.round(sqlPct * 10) / 10);
      expect(appMetrics.slaCompliancePct).toBe(50);

      expect(appMetrics.medianResolutionHours).toBe(
        Math.round(Number(row.median_hours) * 10) / 10
      );
      expect(appMetrics.medianResolutionHours).toBe(6);

      // CSV export returns only the 3 tickets created in 7d range
      const csvRows = await getTicketsForCsvExport(technician, 7, refNow);
      expect(csvRows).toHaveLength(3);

      // Requester is blocked from both dashboard and CSV export
      await expect(
        getDashboardMetricsForUser(requester, 7, refNow)
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(
        getTicketsForCsvExport(requester, 7, refNow)
      ).rejects.toMatchObject({ statusCode: 403 });
    },
    30_000
  );

  it(
    "runs full 200-ticket reset safely twice and keeps seed idempotent",
    async () => {
      await resetDemoDatabase({ withTickets: true, referenceNow: refNow });
      await resetDemoDatabase({ withTickets: true, referenceNow: refNow });
      const extraInserted = await seedDemoTickets(refNow);

      expect(extraInserted).toBe(0);
      const [{ total }] = await db
        .select({ total: count() })
        .from(schema.tickets);
      expect(Number(total)).toBe(200);

      const metrics90 = await getDashboardMetricsForUser(
        technician,
        90,
        refNow
      );
      expect(metrics90.createdInRange).toBe(200);
      expect(metrics90.currentlyUnresolved).toBeGreaterThan(0);
      expect(metrics90.currentlyBreached).toBeGreaterThan(0);
      expect(metrics90.slaCompliancePct).not.toBeNull();
    },
    45_000
  );
});
