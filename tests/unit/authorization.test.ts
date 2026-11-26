import { describe, it, expect } from "vitest";
import { authorize, canViewInternalNotes } from "@/lib/authorization";
import type { SessionUser, TicketAuthContext } from "@/types";

const requesterA: SessionUser = {
  id: "req-a",
  name: "Amira Zainal",
  email: "amira.zainal@resolvedesk.demo",
  role: "requester",
  isDemoAccount: true,
};

const requesterB: SessionUser = {
  id: "req-b",
  name: "Daniel Tan",
  email: "daniel.tan@resolvedesk.demo",
  role: "requester",
  isDemoAccount: true,
};

const technician: SessionUser = {
  id: "tech-1",
  name: "Farah Nordin",
  email: "farah.nordin@resolvedesk.demo",
  role: "technician",
  isDemoAccount: true,
};

function makeTicket(overrides: Partial<TicketAuthContext> = {}): TicketAuthContext {
  return {
    id: 1,
    requesterId: requesterA.id,
    assigneeId: null,
    status: "open",
    ...overrides,
  };
}

describe("authorize", () => {
  it("rejects unauthenticated callers with 401 across all actions", () => {
    const actions = [
      "ticket:create",
      "ticket:list",
      "ticket:view",
      "ticket:assign",
      "ticket:change_priority",
      "ticket:transition",
      "comment:create",
      "comment:create_internal",
      "comment:view_internal",
      "dashboard:view",
      "export:csv",
    ] as const;

    for (const action of actions) {
      const res = authorize({
        user: null,
        action,
        ticket: makeTicket(),
        targetStatus: "in_progress",
      });
      expect(res.allowed).toBe(false);
      expect(res.statusCode).toBe(401);
    }
  });

  describe("ticket:view", () => {
    it("allows requester to view own ticket", () => {
      const res = authorize({
        user: requesterA,
        action: "ticket:view",
        ticket: makeTicket({ requesterId: requesterA.id }),
      });
      expect(res.allowed).toBe(true);
    });

    it("returns 404 (not 403) when requester tries to view another user's ticket", () => {
      const res = authorize({
        user: requesterB,
        action: "ticket:view",
        ticket: makeTicket({ requesterId: requesterA.id }),
      });
      expect(res.allowed).toBe(false);
      expect(res.statusCode).toBe(404);
    });

    it("allows technician to view any ticket", () => {
      const res = authorize({
        user: technician,
        action: "ticket:view",
        ticket: makeTicket({ requesterId: requesterA.id }),
      });
      expect(res.allowed).toBe(true);
    });
  });

  describe("role restrictions", () => {
    it("denies requester access to dashboard, CSV export, internal notes, assignment, and priority", () => {
      for (const action of [
        "dashboard:view",
        "export:csv",
        "comment:view_internal",
        "comment:create_internal",
        "ticket:assign",
        "ticket:change_priority",
      ] as const) {
        const res = authorize({
          user: requesterA,
          action,
          ticket: makeTicket(),
        });
        expect(res.allowed).toBe(false);
        expect(res.statusCode).toBe(403);
      }
      expect(canViewInternalNotes(requesterA)).toBe(false);
      expect(canViewInternalNotes(technician)).toBe(true);
    });
  });

  describe("ticket:assign and ticket:change_priority", () => {
    it("prevents unassigning an in_progress ticket", () => {
      const res = authorize({
        user: technician,
        action: "ticket:assign",
        ticket: makeTicket({ status: "in_progress", assigneeId: technician.id }),
        targetAssigneeId: null,
      });
      expect(res.allowed).toBe(false);
      expect(res.statusCode).toBe(422);
    });

    it("allows reassigning an in_progress ticket to another technician", () => {
      const res = authorize({
        user: technician,
        action: "ticket:assign",
        ticket: makeTicket({ status: "in_progress", assigneeId: technician.id }),
        targetAssigneeId: "tech-2",
      });
      expect(res.allowed).toBe(true);
    });

    it("rejects priority changes when resolved or closed", () => {
      for (const status of ["resolved", "closed"] as const) {
        const res = authorize({
          user: technician,
          action: "ticket:change_priority",
          ticket: makeTicket({ status }),
        });
        expect(res.allowed).toBe(false);
        expect(res.statusCode).toBe(422);
      }
    });
  });

  describe("ticket:transition and closed immutability", () => {
    it("enforces who can transition between statuses", () => {
      // open -> in_progress: technician only
      expect(
        authorize({
          user: requesterA,
          action: "ticket:transition",
          ticket: makeTicket({ status: "open" }),
          targetStatus: "in_progress",
        }).statusCode
      ).toBe(403);

      expect(
        authorize({
          user: technician,
          action: "ticket:transition",
          ticket: makeTicket({ status: "open" }),
          targetStatus: "in_progress",
        }).allowed
      ).toBe(true);

      // in_progress -> resolved: technician only
      expect(
        authorize({
          user: requesterA,
          action: "ticket:transition",
          ticket: makeTicket({ status: "in_progress" }),
          targetStatus: "resolved",
        }).statusCode
      ).toBe(403);

      // resolved -> closed & resolved -> in_progress: owner requester or technician
      expect(
        authorize({
          user: requesterA,
          action: "ticket:transition",
          ticket: makeTicket({ status: "resolved" }),
          targetStatus: "closed",
        }).allowed
      ).toBe(true);

      expect(
        authorize({
          user: requesterB,
          action: "ticket:transition",
          ticket: makeTicket({ status: "resolved" }),
          targetStatus: "closed",
        }).statusCode
      ).toBe(404);

      expect(
        authorize({
          user: requesterA,
          action: "ticket:transition",
          ticket: makeTicket({ status: "resolved" }),
          targetStatus: "in_progress",
        }).allowed
      ).toBe(true);
    });

    it("blocks all mutations on closed tickets", () => {
      const closedTicket = makeTicket({ status: "closed", assigneeId: technician.id });
      expect(
        authorize({
          user: technician,
          action: "ticket:assign",
          ticket: closedTicket,
          targetAssigneeId: technician.id,
        }).statusCode
      ).toBe(422);
      expect(
        authorize({
          user: technician,
          action: "ticket:transition",
          ticket: closedTicket,
          targetStatus: "in_progress",
        }).statusCode
      ).toBe(422);
      expect(
        authorize({
          user: technician,
          action: "comment:create",
          ticket: closedTicket,
          isInternalComment: false,
        }).statusCode
      ).toBe(422);
    });
  });

  describe("comment:create", () => {
    it("blocks requester from posting internal notes", () => {
      const res = authorize({
        user: requesterA,
        action: "comment:create",
        ticket: makeTicket(),
        isInternalComment: true,
      });
      expect(res.allowed).toBe(false);
      expect(res.statusCode).toBe(403);
    });

    it("returns 404 when requester tries to comment on someone else's ticket", () => {
      const res = authorize({
        user: requesterB,
        action: "comment:create",
        ticket: makeTicket({ requesterId: requesterA.id }),
        isInternalComment: false,
      });
      expect(res.allowed).toBe(false);
      expect(res.statusCode).toBe(404);
    });
  });
});
