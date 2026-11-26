import { db } from "@/db";
import { ticketEvents, tickets } from "@/db/schema";
import { authorize } from "@/lib/authorization";
import { DEFAULT_PRIORITY, DEFAULT_STATUS } from "@/lib/constants";
import { calculateDueAt } from "@/lib/sla";
import { createTicketSchema } from "@/lib/validators";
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
