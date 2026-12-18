import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { DEMO_ACCOUNTS, SLA_TARGET_MS } from "@/lib/constants";
import { getTicketDetail } from "@/server/queries/ticket-queries";
import {
  addCommentForUser,
  assignTicketForUser,
  changePriorityForUser,
  createTicketForUser,
  TicketServiceError,
  transitionTicketForUser,
} from "@/server/services/ticket-service";
import type { SessionUser } from "@/types";
import { resetDemoDatabase } from "../../scripts/reset";
import { ensureTestDatabaseReady, teardownTestDatabase } from "./setup";

const requesterA: SessionUser = { ...DEMO_ACCOUNTS[0], isDemoAccount: true };
const requesterB: SessionUser = { ...DEMO_ACCOUNTS[1], isDemoAccount: true };
const tech1: SessionUser = { ...DEMO_ACCOUNTS[2], isDemoAccount: true };
const tech2: SessionUser = { ...DEMO_ACCOUNTS[3], isDemoAccount: true };

describe("M3 workflow transitions, internal notes, roles, and concurrency", () => {
  beforeAll(async () => {
    process.env.DEMO_DATABASE = "true";
    await ensureTestDatabaseReady();
    await resetDemoDatabase({ withTickets: false });
  }, 30_000);

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it(
    "isolates internal notes and internal activity events from requesters",
    async () => {
      const ticket = await createTicketForUser(requesterA, {
        title: "Outlook calendar sync stalling on startup",
        description:
          "Shared department calendars fail to refresh after morning login.",
        category: "Software",
      });

      await addCommentForUser(tech1, ticket.id, {
        body: "Checked Exchange logs: user mailbox quota looks close to limit.",
        isInternal: true,
      });

      await addCommentForUser(tech1, ticket.id, {
        body: "We are checking your mailbox sync settings now.",
        isInternal: false,
      });

      const techView = await getTicketDetail(tech1, ticket.id);
      expect(techView?.comments).toHaveLength(2);
      expect(techView?.comments.some((c) => c.isInternal)).toBe(true);
      expect(
        techView?.events.some(
          (e) => e.eventType === "comment_added" && e.newValue === "internal"
        )
      ).toBe(true);

      const reqView = await getTicketDetail(requesterA, ticket.id);
      expect(reqView?.comments).toHaveLength(1);
      expect(reqView?.comments[0].isInternal).toBe(false);
      expect(reqView?.comments[0].body).toBe(
        "We are checking your mailbox sync settings now."
      );
      expect(
        reqView?.events.some(
          (e) => e.eventType === "comment_added" && e.newValue === "internal"
        )
      ).toBe(false);
    },
    30_000
  );

  it(
    "enforces role restrictions on direct server calls",
    async () => {
      const ticket = await createTicketForUser(requesterA, {
        title: "Wi-Fi drops on meeting room floor",
        description:
          "Laptop loses Wi-Fi signal every 10 minutes near conference room B.",
        category: "Network",
      });

      // Requester cannot assign, change priority, start, resolve, or post internal note
      await expect(
        assignTicketForUser(requesterA, ticket.id, {
          assigneeId: tech1.id,
          version: ticket.version,
        })
      ).rejects.toMatchObject({ statusCode: 403 });

      await expect(
        changePriorityForUser(requesterA, ticket.id, {
          priority: "P1",
          version: ticket.version,
        })
      ).rejects.toMatchObject({ statusCode: 403 });

      await expect(
        transitionTicketForUser(requesterA, ticket.id, {
          targetStatus: "in_progress",
          assigneeId: tech1.id,
          version: ticket.version,
        })
      ).rejects.toMatchObject({ statusCode: 403 });

      await expect(
        addCommentForUser(requesterA, ticket.id, {
          body: "Trying internal flag",
          isInternal: true,
        })
      ).rejects.toMatchObject({ statusCode: 403 });

      // Other requester gets 404 on transitions/comments
      await expect(
        addCommentForUser(requesterB, ticket.id, {
          body: "Should not see this ticket",
          isInternal: false,
        })
      ).rejects.toMatchObject({ statusCode: 404 });
    },
    30_000
  );

  it(
    "executes full lifecycle with SLA recalculation, reopen preservation, and closed lock",
    async () => {
      const t0 = new Date("2026-11-20T00:00:00.000Z");
      const created = await createTicketForUser(
        requesterA,
        {
          title: "HR portal SSO redirect loop",
          description:
            "Browser keeps redirecting between login and portal home page.",
          category: "Account",
        },
        t0
      );

      // Priority P3 -> P1 recalculates dueAt from t0 (+4h)
      const t1 = new Date("2026-11-20T01:00:00.000Z");
      const prioritized = await changePriorityForUser(
        tech1,
        created.id,
        { priority: "P1", version: created.version },
        t1
      );
      expect(prioritized.priority).toBe("P1");
      expect(prioritized.dueAt.getTime()).toBe(t0.getTime() + SLA_TARGET_MS.P1);

      // Start work with tech1
      const t2 = new Date("2026-11-20T01:30:00.000Z");
      const started = await transitionTicketForUser(
        tech1,
        created.id,
        {
          targetStatus: "in_progress",
          assigneeId: tech1.id,
          version: prioritized.version,
        },
        t2
      );
      expect(started.status).toBe("in_progress");
      expect(started.assigneeId).toBe(tech1.id);

      // Cannot unassign while in_progress
      await expect(
        assignTicketForUser(tech1, created.id, {
          assigneeId: null,
          version: started.version,
        })
      ).rejects.toMatchObject({ statusCode: 422 });

      // Resolve with public comment
      const t3 = new Date("2026-11-20T02:30:00.000Z");
      const resolved = await transitionTicketForUser(
        tech1,
        created.id,
        {
          targetStatus: "resolved",
          resolutionComment: "Cleared stale SAML assertion cache.",
          version: started.version,
        },
        t3
      );
      expect(resolved.status).toBe("resolved");
      expect(resolved.resolvedAt?.getTime()).toBe(t3.getTime());

      // Reopen by requester A: clears resolvedAt, keeps assigneeId & original dueAt
      const t4 = new Date("2026-11-20T03:00:00.000Z");
      const reopened = await transitionTicketForUser(
        requesterA,
        created.id,
        {
          targetStatus: "in_progress",
          reason: "Loop still happens in Edge browser.",
          version: resolved.version,
        },
        t4
      );
      expect(reopened.status).toBe("in_progress");
      expect(reopened.resolvedAt).toBeNull();
      expect(reopened.assigneeId).toBe(tech1.id);
      expect(reopened.dueAt.getTime()).toBe(t0.getTime() + SLA_TARGET_MS.P1);

      // Re-resolve and close
      const t5 = new Date("2026-11-20T03:30:00.000Z");
      const reResolved = await transitionTicketForUser(
        tech2,
        created.id,
        {
          targetStatus: "resolved",
          resolutionComment: "Updated cookie SameSite config for Edge.",
          version: reopened.version,
        },
        t5
      );

      const t6 = new Date("2026-11-20T03:45:00.000Z");
      const closed = await transitionTicketForUser(
        requesterA,
        created.id,
        {
          targetStatus: "closed",
          version: reResolved.version,
        },
        t6
      );
      expect(closed.status).toBe("closed");
      expect(closed.closedAt?.getTime()).toBe(t6.getTime());

      // Closed is final: no comment, assign, priority, or transition allowed
      await expect(
        addCommentForUser(tech1, created.id, {
          body: "Too late",
          isInternal: false,
        })
      ).rejects.toMatchObject({ statusCode: 422 });
      await expect(
        assignTicketForUser(tech1, created.id, {
          assigneeId: tech2.id,
          version: closed.version,
        })
      ).rejects.toMatchObject({ statusCode: 422 });
      await expect(
        changePriorityForUser(tech1, created.id, {
          priority: "P4",
          version: closed.version,
        })
      ).rejects.toMatchObject({ statusCode: 422 });
    },
    30_000
  );

  it(
    "rejects conflicting concurrent updates using optimistic version check",
    async () => {
      const ticket = await createTicketForUser(requesterA, {
        title: "Barcode scanner pairing failure",
        description:
          "Warehouse handheld scanner refuses to pair over Bluetooth.",
        category: "Hardware",
      });

      // Technician 1 reads version 1 and updates priority (version becomes 2)
      const updatedByTech1 = await changePriorityForUser(tech1, ticket.id, {
        priority: "P2",
        version: ticket.version,
      });
      expect(updatedByTech1.version).toBe(ticket.version + 1);

      // Technician 2 attempts update with stale version 1 -> 409 Conflict
      let caught: unknown;
      try {
        await assignTicketForUser(tech2, ticket.id, {
          assigneeId: tech2.id,
          version: ticket.version,
        });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(TicketServiceError);
      expect((caught as TicketServiceError).statusCode).toBe(409);

      const latest = await getTicketDetail(tech1, ticket.id);
      expect(latest?.priority).toBe("P2");
      expect(latest?.assigneeId).toBeNull();
    },
    30_000
  );
});
