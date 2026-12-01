import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { comments, ticketEvents, tickets, user } from "@/db/schema";
import { authorize } from "@/lib/authorization";
import { DEFAULT_PRIORITY, DEFAULT_STATUS } from "@/lib/constants";
import { calculateDueAt } from "@/lib/sla";
import {
  validateAssignment,
  validatePriorityChange,
  validateTransition,
} from "@/lib/transitions";
import {
  assignTicketSchema,
  changePrioritySchema,
  createCommentSchema,
  createTicketSchema,
  transitionTicketSchema,
} from "@/lib/validators";
import type { SessionUser } from "@/types";

export class TicketServiceError extends Error {
  readonly statusCode: number;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    statusCode: number,
    message: string,
    fieldErrors?: Record<string, string[]>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
  }
}

export async function createTicketForUser(
  caller: SessionUser,
  rawInput: unknown,
  now: Date = new Date()
) {
  const authResult = authorize({ user: caller, action: "ticket:create" });
  if (!authResult.allowed) {
    throw new TicketServiceError(
      authResult.statusCode,
      authResult.reason || "Unauthorized"
    );
  }

  const parsed = createTicketSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TicketServiceError(
      400,
      "Please check the form fields.",
      parsed.error.flatten().fieldErrors
    );
  }

  const { title, description, category } = parsed.data;
  const dueAt = calculateDueAt(now, DEFAULT_PRIORITY);

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(tickets)
      .values({
        title,
        description,
        category,
        priority: DEFAULT_PRIORITY,
        status: DEFAULT_STATUS,
        requesterId: caller.id,
        assigneeId: null,
        createdAt: now,
        updatedAt: now,
        dueAt,
        resolvedAt: null,
        closedAt: null,
      })
      .returning();

    await tx.insert(ticketEvents).values({
      ticketId: inserted.id,
      actorId: caller.id,
      eventType: "ticket_created",
      oldValue: null,
      newValue: DEFAULT_STATUS,
      reason: null,
      createdAt: now,
    });

    return inserted;
  });

  return created;
}

export async function assignTicketForUser(
  caller: SessionUser,
  ticketId: number,
  rawInput: unknown,
  now: Date = new Date()
) {
  const parsed = assignTicketSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TicketServiceError(
      400,
      "Invalid assignment input.",
      parsed.error.flatten().fieldErrors
    );
  }

  const { assigneeId, version } = parsed.data;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, ticketId))
      .limit(1);

    const authResult = authorize({
      user: caller,
      action: "ticket:assign",
      ticket: existing
        ? {
            id: existing.id,
            requesterId: existing.requesterId,
            assigneeId: existing.assigneeId,
            status: existing.status,
          }
        : undefined,
      targetAssigneeId: assigneeId,
    });

    if (!authResult.allowed) {
      throw new TicketServiceError(
        authResult.statusCode,
        authResult.reason || "Unauthorized"
      );
    }

    const ruleCheck = validateAssignment(existing, assigneeId);
    if (!ruleCheck.valid) {
      throw new TicketServiceError(422, ruleCheck.error);
    }

    let newAssigneeName: string | null = null;
    if (assigneeId !== null) {
      const [tech] = await tx
        .select({ id: user.id, name: user.name, role: user.role })
        .from(user)
        .where(eq(user.id, assigneeId))
        .limit(1);

      if (!tech || tech.role !== "technician") {
        throw new TicketServiceError(
          400,
          "Assignee must be a valid technician account."
        );
      }
      newAssigneeName = tech.name;
    }

    let oldAssigneeName: string | null = null;
    if (existing.assigneeId) {
      const [oldTech] = await tx
        .select({ name: user.name })
        .from(user)
        .where(eq(user.id, existing.assigneeId))
        .limit(1);
      oldAssigneeName = oldTech?.name ?? existing.assigneeId;
    }

    if (existing.version !== version) {
      throw new TicketServiceError(
        409,
        "This ticket was updated by someone else. Refresh the page and try again."
      );
    }

    if (existing.assigneeId === assigneeId) {
      return existing;
    }

    const [updated] = await tx
      .update(tickets)
      .set({
        assigneeId,
        updatedAt: now,
        version: sql`${tickets.version} + 1`,
      })
      .where(and(eq(tickets.id, ticketId), eq(tickets.version, version)))
      .returning();

    if (!updated) {
      throw new TicketServiceError(
        409,
        "This ticket was updated by someone else. Refresh the page and try again."
      );
    }

    await tx.insert(ticketEvents).values({
      ticketId: updated.id,
      actorId: caller.id,
      eventType: "assignment_change",
      oldValue: oldAssigneeName ?? "Unassigned",
      newValue: newAssigneeName ?? "Unassigned",
      reason: null,
      createdAt: now,
    });

    return updated;
  });
}

export async function changePriorityForUser(
  caller: SessionUser,
  ticketId: number,
  rawInput: unknown,
  now: Date = new Date()
) {
  const parsed = changePrioritySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TicketServiceError(
      400,
      "Invalid priority input.",
      parsed.error.flatten().fieldErrors
    );
  }

  const { priority, version } = parsed.data;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, ticketId))
      .limit(1);

    const authResult = authorize({
      user: caller,
      action: "ticket:change_priority",
      ticket: existing
        ? {
            id: existing.id,
            requesterId: existing.requesterId,
            assigneeId: existing.assigneeId,
            status: existing.status,
          }
        : undefined,
    });

    if (!authResult.allowed) {
      throw new TicketServiceError(
        authResult.statusCode,
        authResult.reason || "Unauthorized"
      );
    }

    const ruleCheck = validatePriorityChange(existing, priority);
    if (!ruleCheck.valid) {
      throw new TicketServiceError(422, ruleCheck.error);
    }

    if (existing.version !== version) {
      throw new TicketServiceError(
        409,
        "This ticket was updated by someone else. Refresh the page and try again."
      );
    }

    if (existing.priority === priority) {
      return existing;
    }

    const [updated] = await tx
      .update(tickets)
      .set({
        priority,
        dueAt: ruleCheck.nextDueAt,
        updatedAt: now,
        version: sql`${tickets.version} + 1`,
      })
      .where(and(eq(tickets.id, ticketId), eq(tickets.version, version)))
      .returning();

    if (!updated) {
      throw new TicketServiceError(
        409,
        "This ticket was updated by someone else. Refresh the page and try again."
      );
    }

    await tx.insert(ticketEvents).values({
      ticketId: updated.id,
      actorId: caller.id,
      eventType: "priority_change",
      oldValue: existing.priority,
      newValue: priority,
      reason: null,
      createdAt: now,
    });

    return updated;
  });
}

export async function transitionTicketForUser(
  caller: SessionUser,
  ticketId: number,
  rawInput: unknown,
  now: Date = new Date()
) {
  const parsed = transitionTicketSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TicketServiceError(
      400,
      "Invalid transition request.",
      parsed.error.flatten().fieldErrors
    );
  }

  const { targetStatus, version, assigneeId, resolutionComment, reason } =
    parsed.data;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, ticketId))
      .limit(1);

    const authResult = authorize({
      user: caller,
      action: "ticket:transition",
      ticket: existing
        ? {
            id: existing.id,
            requesterId: existing.requesterId,
            assigneeId: existing.assigneeId,
            status: existing.status,
          }
        : undefined,
      targetStatus,
    });

    if (!authResult.allowed) {
      throw new TicketServiceError(
        authResult.statusCode,
        authResult.reason || "Unauthorized"
      );
    }

    const transition = validateTransition(
      {
        status: existing.status,
        assigneeId: existing.assigneeId,
        createdAt: existing.createdAt,
        dueAt: existing.dueAt,
        resolvedAt: existing.resolvedAt,
        closedAt: existing.closedAt,
      },
      {
        targetStatus,
        assigneeId,
        resolutionComment,
        reason,
      },
      now
    );

    if (!transition.valid) {
      throw new TicketServiceError(422, transition.error);
    }

    // If open -> in_progress supplies an assignee, verify it is a valid technician
    let oldAssigneeName: string | null = null;
    let newAssigneeName: string | null = null;
    const assigneeChanged =
      transition.nextAssigneeId !== existing.assigneeId;

    if (assigneeChanged && transition.nextAssigneeId) {
      const [tech] = await tx
        .select({ id: user.id, name: user.name, role: user.role })
        .from(user)
        .where(eq(user.id, transition.nextAssigneeId))
        .limit(1);

      if (!tech || tech.role !== "technician") {
        throw new TicketServiceError(
          400,
          "Assignee must be a valid technician account."
        );
      }
      newAssigneeName = tech.name;
    }

    if (assigneeChanged && existing.assigneeId) {
      const [oldTech] = await tx
        .select({ name: user.name })
        .from(user)
        .where(eq(user.id, existing.assigneeId))
        .limit(1);
      oldAssigneeName = oldTech?.name ?? existing.assigneeId;
    }

    if (existing.version !== version) {
      throw new TicketServiceError(
        409,
        "This ticket was updated by someone else. Refresh the page and try again."
      );
    }

    const [updated] = await tx
      .update(tickets)
      .set({
        status: transition.toStatus,
        assigneeId: transition.nextAssigneeId,
        resolvedAt: transition.nextResolvedAt,
        closedAt: transition.nextClosedAt,
        updatedAt: now,
        version: sql`${tickets.version} + 1`,
      })
      .where(and(eq(tickets.id, ticketId), eq(tickets.version, version)))
      .returning();

    if (!updated) {
      throw new TicketServiceError(
        409,
        "This ticket was updated by someone else. Refresh the page and try again."
      );
    }

    if (assigneeChanged) {
      await tx.insert(ticketEvents).values({
        ticketId: updated.id,
        actorId: caller.id,
        eventType: "assignment_change",
        oldValue: oldAssigneeName ?? "Unassigned",
        newValue: newAssigneeName ?? "Unassigned",
        reason: null,
        createdAt: now,
      });
    }

    if (transition.toStatus === "resolved" && transition.resolutionComment) {
      await tx.insert(comments).values({
        ticketId: updated.id,
        authorId: caller.id,
        body: transition.resolutionComment,
        isInternal: false,
        createdAt: now,
      });

      await tx.insert(ticketEvents).values({
        ticketId: updated.id,
        actorId: caller.id,
        eventType: "comment_added",
        oldValue: null,
        newValue: "public",
        reason: null,
        createdAt: now,
      });
    }

    await tx.insert(ticketEvents).values({
      ticketId: updated.id,
      actorId: caller.id,
      eventType: "status_change",
      oldValue: transition.fromStatus,
      newValue: transition.toStatus,
      reason: transition.reason ?? null,
      createdAt: now,
    });

    return updated;
  });
}

export async function addCommentForUser(
  caller: SessionUser,
  ticketId: number,
  rawInput: unknown,
  now: Date = new Date()
) {
  const parsed = createCommentSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TicketServiceError(
      400,
      "Please check your comment.",
      parsed.error.flatten().fieldErrors
    );
  }

  const { body, isInternal } = parsed.data;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, ticketId))
      .limit(1);

    const authResult = authorize({
      user: caller,
      action: "comment:create",
      ticket: existing
        ? {
            id: existing.id,
            requesterId: existing.requesterId,
            assigneeId: existing.assigneeId,
            status: existing.status,
          }
        : undefined,
      isInternalComment: isInternal,
    });

    if (!authResult.allowed) {
      throw new TicketServiceError(
        authResult.statusCode,
        authResult.reason || "Unauthorized"
      );
    }

    // Re-verify ticket is still not closed inside the write statement
    const [touched] = await tx
      .update(tickets)
      .set({ updatedAt: now })
      .where(and(eq(tickets.id, ticketId), ne(tickets.status, "closed")))
      .returning({ id: tickets.id });

    if (!touched) {
      throw new TicketServiceError(
        422,
        "Closed tickets cannot be commented on."
      );
    }

    const [createdComment] = await tx
      .insert(comments)
      .values({
        ticketId,
        authorId: caller.id,
        body,
        isInternal,
        createdAt: now,
      })
      .returning();

    await tx.insert(ticketEvents).values({
      ticketId,
      actorId: caller.id,
      eventType: "comment_added",
      oldValue: null,
      newValue: isInternal ? "internal" : "public",
      reason: null,
      createdAt: now,
    });

    return createdComment;
  });
}
