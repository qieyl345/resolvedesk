import { describe, it, expect } from "vitest";
import { STATUSES } from "@/lib/constants";
import {
  validateAssignment,
  validatePriorityChange,
  validateTransition,
  type TransitionTicketState,
} from "@/lib/transitions";

const createdAt = new Date("2026-11-20T00:00:00.000Z");
const dueAt = new Date("2026-11-21T00:00:00.000Z");
const now = new Date("2026-11-20T05:00:00.000Z");

function makeState(
  overrides: Partial<TransitionTicketState> = {}
): TransitionTicketState {
  return {
    status: "open",
    assigneeId: null,
    createdAt,
    dueAt,
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

describe("validateTransition", () => {
  it("allows open -> in_progress only when an assignee is present", () => {
    const missingAssignee = validateTransition(
      makeState({ status: "open", assigneeId: null }),
      { targetStatus: "in_progress" },
      now
    );
    expect(missingAssignee.valid).toBe(false);

    const withTicketAssignee = validateTransition(
      makeState({ status: "open", assigneeId: "tech-1" }),
      { targetStatus: "in_progress" },
      now
    );
    expect(withTicketAssignee.valid).toBe(true);
    if (withTicketAssignee.valid) {
      expect(withTicketAssignee.toStatus).toBe("in_progress");
      expect(withTicketAssignee.nextAssigneeId).toBe("tech-1");
    }

    const withInputAssignee = validateTransition(
      makeState({ status: "open", assigneeId: null }),
      { targetStatus: "in_progress", assigneeId: "tech-2" },
      now
    );
    expect(withInputAssignee.valid).toBe(true);
    if (withInputAssignee.valid) {
      expect(withInputAssignee.nextAssigneeId).toBe("tech-2");
    }
  });

  it("allows in_progress -> resolved only with a non-empty resolution comment", () => {
    expect(
      validateTransition(
        makeState({ status: "in_progress", assigneeId: "tech-1" }),
        { targetStatus: "resolved", resolutionComment: "   " },
        now
      ).valid
    ).toBe(false);

    const ok = validateTransition(
      makeState({ status: "in_progress", assigneeId: "tech-1" }),
      { targetStatus: "resolved", resolutionComment: "Replaced faulty cable." },
      now
    );
    expect(ok.valid).toBe(true);
    if (ok.valid) {
      expect(ok.nextResolvedAt?.getTime()).toBe(now.getTime());
      expect(ok.resolutionComment).toBe("Replaced faulty cable.");
    }
  });

  it("allows resolved -> closed and sets closedAt", () => {
    const resolvedAt = new Date("2026-11-20T03:00:00.000Z");
    const ok = validateTransition(
      makeState({ status: "resolved", assigneeId: "tech-1", resolvedAt }),
      { targetStatus: "closed" },
      now
    );
    expect(ok.valid).toBe(true);
    if (ok.valid) {
      expect(ok.nextClosedAt?.getTime()).toBe(now.getTime());
      expect(ok.nextResolvedAt?.getTime()).toBe(resolvedAt.getTime());
    }
  });

  it("allows resolved -> in_progress (reopen) with reason, clearing resolvedAt and keeping assignee", () => {
    const resolvedAt = new Date("2026-11-20T03:00:00.000Z");
    expect(
      validateTransition(
        makeState({ status: "resolved", assigneeId: "tech-1", resolvedAt }),
        { targetStatus: "in_progress", reason: "  " },
        now
      ).valid
    ).toBe(false);

    const ok = validateTransition(
      makeState({ status: "resolved", assigneeId: "tech-1", resolvedAt }),
      { targetStatus: "in_progress", reason: "Issue recurred after reboot." },
      now
    );
    expect(ok.valid).toBe(true);
    if (ok.valid) {
      expect(ok.nextResolvedAt).toBeNull();
      expect(ok.nextAssigneeId).toBe("tech-1");
      expect(ok.reason).toBe("Issue recurred after reboot.");
    }
  });

  it("rejects all invalid transitions including any transition out of closed", () => {
    const invalidPairs: Array<[TransitionTicketState["status"], TransitionTicketState["status"]]> = [
      ["open", "open"],
      ["open", "resolved"],
      ["open", "closed"],
      ["in_progress", "open"],
      ["in_progress", "in_progress"],
      ["in_progress", "closed"],
      ["resolved", "open"],
      ["resolved", "resolved"],
    ];

    for (const [from, to] of invalidPairs) {
      const res = validateTransition(
        makeState({ status: from, assigneeId: "tech-1" }),
        {
          targetStatus: to,
          assigneeId: "tech-1",
          resolutionComment: "done",
          reason: "needed",
        },
        now
      );
      expect(res.valid).toBe(false);
    }

    for (const to of STATUSES) {
      const res = validateTransition(
        makeState({ status: "closed", assigneeId: "tech-1" }),
        {
          targetStatus: to,
          assigneeId: "tech-1",
          resolutionComment: "done",
          reason: "needed",
        },
        now
      );
      expect(res.valid).toBe(false);
    }
  });
});

describe("validateAssignment & validatePriorityChange", () => {
  it("prevents unassigning in_progress tickets and modifying closed tickets", () => {
    expect(validateAssignment({ status: "open" }, null).valid).toBe(true);
    expect(validateAssignment({ status: "in_progress" }, null).valid).toBe(false);
    expect(validateAssignment({ status: "in_progress" }, "tech-2").valid).toBe(
      true
    );
    expect(validateAssignment({ status: "closed" }, "tech-2").valid).toBe(false);
  });

  it("allows priority changes only for open/in_progress and recalculates from createdAt", () => {
    const openRes = validatePriorityChange({ status: "open", createdAt }, "P1");
    expect(openRes.valid).toBe(true);
    if (openRes.valid) {
      expect(openRes.nextDueAt.toISOString()).toBe("2026-11-20T04:00:00.000Z");
    }

    expect(
      validatePriorityChange({ status: "in_progress", createdAt }, "P2").valid
    ).toBe(true);
    expect(
      validatePriorityChange({ status: "resolved", createdAt }, "P1").valid
    ).toBe(false);
    expect(
      validatePriorityChange({ status: "closed", createdAt }, "P1").valid
    ).toBe(false);
  });
});
