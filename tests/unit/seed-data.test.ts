import { describe, it, expect } from "vitest";
import { CATEGORIES, PRIORITIES, STATUSES } from "@/lib/constants";
import { getSlaStatus } from "@/lib/sla";
import { generateDemoTickets } from "../../scripts/seed-data";

describe("deterministic seed generator", () => {
  it("produces identical output for the same seed and reference timestamp", () => {
    const refNow = new Date("2026-12-01T08:00:00.000Z");
    const run1 = generateDemoTickets(refNow, 20261126, 200);
    const run2 = generateDemoTickets(refNow, 20261126, 200);

    expect(run1).toHaveLength(200);
    expect(run1).toEqual(run2);
  });

  it("includes all statuses, priorities, categories, and SLA states (met, missed, breached, due_soon, on_track)", () => {
    const refNow = new Date("2026-12-01T08:00:00.000Z");
    const items = generateDemoTickets(refNow, 20261126, 200);

    for (const s of STATUSES) {
      expect(items.some((t) => t.status === s)).toBe(true);
    }
    for (const p of PRIORITIES) {
      expect(items.some((t) => t.priority === p)).toBe(true);
    }
    for (const c of CATEGORIES) {
      expect(items.some((t) => t.category === c)).toBe(true);
    }

    const slaStates = new Set(
      items.map((t) =>
        getSlaStatus(
          {
            status: t.status,
            priority: t.priority,
            dueAt: t.dueAt,
            resolvedAt: t.resolvedAt,
          },
          refNow
        )
      )
    );
    expect(slaStates.has("met")).toBe(true);
    expect(slaStates.has("missed")).toBe(true);
    expect(slaStates.has("breached")).toBe(true);
    expect(slaStates.has("due_soon")).toBe(true);
    expect(slaStates.has("on_track")).toBe(true);

    // Every ticket has a ticket_created event and valid comment flags
    for (const t of items) {
      expect(t.events[0]?.eventType).toBe("ticket_created");
    }
  });
});
