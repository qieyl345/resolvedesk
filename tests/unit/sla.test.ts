import { describe, it, expect } from "vitest";
import { SLA_TARGET_MS } from "@/lib/constants";
import {
  calculateDueAt,
  getSlaStatus,
  isBreached,
  isDueSoon,
  metSla,
  recalculateDueAt,
} from "@/lib/sla";

describe("SLA calculations", () => {
  const createdAt = new Date("2026-11-20T00:00:00.000Z");

  it("calculates exact 24/7 SLA due_at for every priority", () => {
    expect(calculateDueAt(createdAt, "P1").toISOString()).toBe(
      "2026-11-20T04:00:00.000Z"
    );
    expect(calculateDueAt(createdAt, "P2").toISOString()).toBe(
      "2026-11-20T08:00:00.000Z"
    );
    expect(calculateDueAt(createdAt, "P3").toISOString()).toBe(
      "2026-11-21T00:00:00.000Z"
    );
    expect(calculateDueAt(createdAt, "P4").toISOString()).toBe(
      "2026-11-23T00:00:00.000Z"
    );
  });

  it("recalculates due_at from original created_at when priority changes", () => {
    const p1Due = recalculateDueAt(createdAt, "P1");
    expect(p1Due.getTime() - createdAt.getTime()).toBe(SLA_TARGET_MS.P1);

    const p4Due = recalculateDueAt(createdAt, "P4");
    expect(p4Due.getTime() - createdAt.getTime()).toBe(SLA_TARGET_MS.P4);
  });

  it("handles exact deadline boundary for unresolved tickets (now === dueAt is not breached)", () => {
    const dueAt = calculateDueAt(createdAt, "P1"); // +4h

    expect(
      isBreached({ status: "open", dueAt }, new Date(dueAt.getTime() - 1))
    ).toBe(false);
    expect(isBreached({ status: "open", dueAt }, dueAt)).toBe(false);
    expect(
      isBreached(
        { status: "in_progress", dueAt },
        new Date(dueAt.getTime() + 1)
      )
    ).toBe(true);
  });

  it("handles exact deadline boundary for resolved/closed SLA compliance (resolvedAt <= dueAt met SLA)", () => {
    const dueAt = calculateDueAt(createdAt, "P2"); // +8h

    expect(
      metSla({ status: "open", dueAt, resolvedAt: null })
    ).toBeNull();
    expect(
      metSla({
        status: "resolved",
        dueAt,
        resolvedAt: new Date(dueAt.getTime() - 1),
      })
    ).toBe(true);
    expect(
      metSla({ status: "resolved", dueAt, resolvedAt: dueAt })
    ).toBe(true);
    expect(
      metSla({
        status: "closed",
        dueAt,
        resolvedAt: new Date(dueAt.getTime() + 1),
      })
    ).toBe(false);
  });

  it("handles exact 25% due-soon boundary for every priority", () => {
    // P1: 4h total -> 25% = 1h (3h elapsed, 1h left)
    const dueP1 = calculateDueAt(createdAt, "P1");
    const exactThresholdP1 = new Date(
      dueP1.getTime() - SLA_TARGET_MS.P1 * 0.25
    );

    expect(
      isDueSoon(
        { status: "open", priority: "P1", dueAt: dueP1 },
        new Date(exactThresholdP1.getTime() - 1)
      )
    ).toBe(false);
    expect(
      isDueSoon(
        { status: "open", priority: "P1", dueAt: dueP1 },
        exactThresholdP1
      )
    ).toBe(true);
    expect(
      isDueSoon({ status: "in_progress", priority: "P1", dueAt: dueP1 }, dueP1)
    ).toBe(true);
    // Breached ticket is not due soon
    expect(
      isDueSoon(
        { status: "in_progress", priority: "P1", dueAt: dueP1 },
        new Date(dueP1.getTime() + 1)
      )
    ).toBe(false);
    // Resolved ticket is not due soon
    expect(
      isDueSoon(
        { status: "resolved", priority: "P1", dueAt: dueP1 },
        exactThresholdP1
      )
    ).toBe(false);
  });

  it("returns accurate composite SLA statuses", () => {
    const dueAt = calculateDueAt(createdAt, "P3"); // +24h; 25% = 6h
    expect(
      getSlaStatus(
        { status: "open", priority: "P3", dueAt, resolvedAt: null },
        new Date("2026-11-20T12:00:00.000Z")
      )
    ).toBe("on_track");
    expect(
      getSlaStatus(
        { status: "in_progress", priority: "P3", dueAt, resolvedAt: null },
        new Date("2026-11-20T18:00:00.000Z")
      )
    ).toBe("due_soon");
    expect(
      getSlaStatus(
        { status: "open", priority: "P3", dueAt, resolvedAt: null },
        new Date("2026-11-21T00:00:01.000Z")
      )
    ).toBe("breached");
    expect(
      getSlaStatus(
        { status: "resolved", priority: "P3", dueAt, resolvedAt: dueAt },
        new Date("2026-11-22T00:00:00.000Z")
      )
    ).toBe("met");
    expect(
      getSlaStatus(
        {
          status: "closed",
          priority: "P3",
          dueAt,
          resolvedAt: new Date(dueAt.getTime() + 1000),
        },
        new Date("2026-11-22T00:00:00.000Z")
      )
    ).toBe("missed");
  });
});
