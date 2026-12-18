import { describe, it, expect } from "vitest";
import {
  computeDashboardMetrics,
  computeMedian,
  getDashboardRangeBounds,
  toKualaLumpurDateKey,
  type DashboardTicketRow,
} from "@/lib/dashboard";

describe("dashboard calculations", () => {
  it("returns null (for No data display) and zeroes when dataset is empty", () => {
    const now = new Date("2026-12-01T10:00:00.000Z");
    const metrics = computeDashboardMetrics([], 7, now);

    expect(metrics.createdInRange).toBe(0);
    expect(metrics.currentlyUnresolved).toBe(0);
    expect(metrics.currentlyBreached).toBe(0);
    expect(metrics.resolvedInRangeCount).toBe(0);
    expect(metrics.slaCompliancePct).toBeNull();
    expect(metrics.medianResolutionHours).toBeNull();
    expect(metrics.dailySeries).toHaveLength(7);
    expect(metrics.dailySeries.every((d) => d.created === 0 && d.resolved === 0)).toBe(
      true
    );
    expect(metrics.unresolvedByPriority.every((p) => p.count === 0)).toBe(true);
    expect(metrics.createdByCategory.every((c) => c.count === 0)).toBe(true);
  });

  it("computes median accurately for empty, odd, and even arrays", () => {
    expect(computeMedian([])).toBeNull();
    expect(computeMedian([12, 2, 6])).toBe(6);
    expect(computeMedian([10, 2, 4, 8])).toBe(6);
  });

  it("groups days accurately on Asia/Kuala_Lumpur (UTC+8) midnight boundaries", () => {
    // 2026-11-30T15:59:59.999Z => 2026-11-30 23:59:59.999 MYT
    expect(
      toKualaLumpurDateKey(new Date("2026-11-30T15:59:59.999Z"))
    ).toBe("2026-11-30");
    // 2026-11-30T16:00:00.000Z => 2026-12-01 00:00:00.000 MYT
    expect(
      toKualaLumpurDateKey(new Date("2026-11-30T16:00:00.000Z"))
    ).toBe("2026-12-01");

    const now = new Date("2026-12-01T02:00:00.000Z"); // 2026-12-01 10:00 MYT
    const bounds = getDashboardRangeBounds(7, now);
    expect(bounds.dayKeys).toEqual([
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
    ]);
    // 2026-11-25 00:00:00 MYT == 2026-11-24T16:00:00.000Z
    expect(bounds.startUtc.toISOString()).toBe("2026-11-24T16:00:00.000Z");
  });

  it("separates range-scoped metrics from all-time unresolved/breached and ignores reopened tickets in resolved metrics", () => {
    const now = new Date("2026-12-01T10:00:00.000Z"); // 18:00 MYT on Dec 1
    const rows: DashboardTicketRow[] = [
      // Created 15 days ago (outside 7d range), still open & breached -> counts in all-time unresolved + breached only
      {
        id: 1,
        category: "Network",
        priority: "P1",
        status: "open",
        createdAt: new Date("2026-11-16T00:00:00.000Z"),
        dueAt: new Date("2026-11-16T04:00:00.000Z"),
        resolvedAt: null,
      },
      // Created 2 days ago, resolved in 2h (met SLA)
      {
        id: 2,
        category: "Hardware",
        priority: "P2",
        status: "resolved",
        createdAt: new Date("2026-11-29T04:00:00.000Z"),
        dueAt: new Date("2026-11-29T12:00:00.000Z"),
        resolvedAt: new Date("2026-11-29T06:00:00.000Z"),
      },
      // Created 1 day ago, closed after 10h (missed P2 8h SLA)
      {
        id: 3,
        category: "Hardware",
        priority: "P2",
        status: "closed",
        createdAt: new Date("2026-11-30T00:00:00.000Z"),
        dueAt: new Date("2026-11-30T08:00:00.000Z"),
        resolvedAt: new Date("2026-11-30T10:00:00.000Z"),
      },
      // Reopened ticket (currently in_progress, resolvedAt cleared, within SLA)
      {
        id: 4,
        category: "Software",
        priority: "P4",
        status: "in_progress",
        createdAt: new Date("2026-11-30T17:00:00.000Z"), // Dec 1 01:00 MYT
        dueAt: new Date("2026-12-03T17:00:00.000Z"),
        resolvedAt: null,
      },
    ];

    const m = computeDashboardMetrics(rows, 7, now);
    expect(m.createdInRange).toBe(3); // ids 2, 3, 4
    expect(m.currentlyUnresolved).toBe(2); // ids 1, 4
    expect(m.currentlyBreached).toBe(1); // id 1 only
    expect(m.resolvedInRangeCount).toBe(2); // ids 2, 3
    expect(m.slaCompliancePct).toBe(50); // 1 of 2 met
    expect(m.medianResolutionHours).toBe(6); // median of [2, 10] = 6

    const dec1 = m.dailySeries.find((d) => d.date === "2026-12-01");
    expect(dec1?.created).toBe(1); // id 4 (2026-11-30T17:00Z -> Dec 1 MYT)
    expect(dec1?.resolved).toBe(0);

    expect(
      m.unresolvedByPriority.find((p) => p.priority === "P1")?.count
    ).toBe(1);
    expect(
      m.unresolvedByPriority.find((p) => p.priority === "P4")?.count
    ).toBe(1);
    expect(
      m.createdByCategory.find((c) => c.category === "Hardware")?.count
    ).toBe(2);
  });
});
