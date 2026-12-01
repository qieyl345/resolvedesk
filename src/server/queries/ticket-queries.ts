import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { comments, ticketEvents, tickets, user } from "@/db/schema";
import { authorize, canViewInternalNotes } from "@/lib/authorization";
import type { TicketListQuery } from "@/lib/validators";
import type {
  Role,
  SessionUser,
  TicketCategory,
  TicketEventType,
  TicketPriority,
  TicketStatus,
} from "@/types";

export interface TicketListItem {
  id: number;
  ticketNumber: string;
  title: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  requesterId: string;
  requesterName: string;
  assigneeId: string | null;
  assigneeName: string | null;
  createdAt: Date;
  updatedAt: Date;
  dueAt: Date;
  resolvedAt: Date | null;
  closedAt: Date | null;
  version: number;
}

export interface TicketListResult {
  items: TicketListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TicketCommentItem {
  id: number;
  ticketId: number;
  authorId: string;
  authorName: string;
  authorRole: Role;
  body: string;
  isInternal: boolean;
  createdAt: Date;
}

export interface TicketEventItem {
  id: number;
  ticketId: number;
  actorId: string;
  actorName: string;
  actorRole: Role;
  eventType: TicketEventType;
  oldValue: string | null;
  newValue: string | null;
  reason: string | null;
  createdAt: Date;
}

export interface TicketDetailData extends TicketListItem {
  description: string;
  comments: TicketCommentItem[];
  events: TicketEventItem[];
}

function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export async function listTickets(
  caller: SessionUser,
  query: TicketListQuery
): Promise<TicketListResult> {
  const authResult = authorize({ user: caller, action: "ticket:list" });
  if (!authResult.allowed) {
    throw new Error(authResult.reason || "Unauthorized");
  }

  const conditions: SQL[] = [];

  // Requesters are strictly scoped to their own tickets
  if (caller.role === "requester") {
    conditions.push(eq(tickets.requesterId, caller.id));
  }

  if (query.status) {
    conditions.push(eq(tickets.status, query.status));
  }
  if (query.priority) {
    conditions.push(eq(tickets.priority, query.priority));
  }
  if (query.category) {
    conditions.push(eq(tickets.category, query.category));
  }
  if (query.q) {
    const pattern = `%${escapeLikePattern(query.q)}%`;
    const searchCond = or(
      ilike(tickets.ticketNumber, pattern),
      ilike(tickets.title, pattern)
    );
    if (searchCond) {
      conditions.push(searchCond);
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const requesterUser = alias(user, "requester_user");
  const assigneeUser = alias(user, "assignee_user");

  const priorityOrder = sql<number>`CASE ${tickets.priority}
    WHEN 'P1' THEN 1
    WHEN 'P2' THEN 2
    WHEN 'P3' THEN 3
    WHEN 'P4' THEN 4
    ELSE 5
  END`;

  const orderBy = (() => {
    switch (query.sort) {
      case "oldest":
        return [asc(tickets.createdAt), asc(tickets.id)];
      case "due_soon":
        return [asc(tickets.dueAt), desc(tickets.id)];
      case "priority":
        return [asc(priorityOrder), asc(tickets.dueAt), desc(tickets.id)];
      case "newest":
      default:
        return [desc(tickets.createdAt), desc(tickets.id)];
    }
  })();

  const offset = (query.page - 1) * query.pageSize;

  const [countRows, rows] = await Promise.all([
    db
      .select({ total: count() })
      .from(tickets)
      .where(whereClause),
    db
      .select({
        id: tickets.id,
        ticketNumber: tickets.ticketNumber,
        title: tickets.title,
        category: tickets.category,
        priority: tickets.priority,
        status: tickets.status,
        requesterId: tickets.requesterId,
        requesterName: requesterUser.name,
        assigneeId: tickets.assigneeId,
        assigneeName: assigneeUser.name,
        createdAt: tickets.createdAt,
        updatedAt: tickets.updatedAt,
        dueAt: tickets.dueAt,
        resolvedAt: tickets.resolvedAt,
        closedAt: tickets.closedAt,
        version: tickets.version,
      })
      .from(tickets)
      .innerJoin(requesterUser, eq(tickets.requesterId, requesterUser.id))
      .leftJoin(assigneeUser, eq(tickets.assigneeId, assigneeUser.id))
      .where(whereClause)
      .orderBy(...orderBy)
      .limit(query.pageSize)
      .offset(offset),
  ]);

  const totalCount = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / query.pageSize));

  return {
    items: rows.map((row) => ({
      ...row,
      assigneeName: row.assigneeName ?? null,
    })),
    totalCount,
    page: query.page,
    pageSize: query.pageSize,
    totalPages,
  };
}

export async function getTicketDetail(
  caller: SessionUser,
  idOrNumber: string | number
): Promise<TicketDetailData | null> {
  const requesterUser = alias(user, "requester_user");
  const assigneeUser = alias(user, "assignee_user");

  let lookupCondition: SQL | undefined;
  if (typeof idOrNumber === "number" && Number.isInteger(idOrNumber) && idOrNumber > 0) {
    lookupCondition = eq(tickets.id, idOrNumber);
  } else if (typeof idOrNumber === "string") {
    const trimmed = idOrNumber.trim();
    if (/^\d+$/.test(trimmed)) {
      const numericId = Number(trimmed);
      if (Number.isSafeInteger(numericId) && numericId > 0) {
        lookupCondition = eq(tickets.id, numericId);
      }
    } else if (/^RD-\d+$/i.test(trimmed)) {
      lookupCondition = eq(tickets.ticketNumber, trimmed.toUpperCase());
    }
  }

  if (!lookupCondition) {
    return null;
  }

  const [ticketRow] = await db
    .select({
      id: tickets.id,
      ticketNumber: tickets.ticketNumber,
      title: tickets.title,
      description: tickets.description,
      category: tickets.category,
      priority: tickets.priority,
      status: tickets.status,
      requesterId: tickets.requesterId,
      requesterName: requesterUser.name,
      assigneeId: tickets.assigneeId,
      assigneeName: assigneeUser.name,
      createdAt: tickets.createdAt,
      updatedAt: tickets.updatedAt,
      dueAt: tickets.dueAt,
      resolvedAt: tickets.resolvedAt,
      closedAt: tickets.closedAt,
      version: tickets.version,
    })
    .from(tickets)
    .innerJoin(requesterUser, eq(tickets.requesterId, requesterUser.id))
    .leftJoin(assigneeUser, eq(tickets.assigneeId, assigneeUser.id))
    .where(lookupCondition)
    .limit(1);

  if (!ticketRow) {
    return null;
  }

  const authResult = authorize({
    user: caller,
    action: "ticket:view",
    ticket: {
      id: ticketRow.id,
      requesterId: ticketRow.requesterId,
      assigneeId: ticketRow.assigneeId,
      status: ticketRow.status,
    },
  });

  if (!authResult.allowed) {
    return null;
  }

  const includeInternal = canViewInternalNotes(caller);

  const commentConditions: SQL[] = [eq(comments.ticketId, ticketRow.id)];
  if (!includeInternal) {
    commentConditions.push(eq(comments.isInternal, false));
  }

  const eventConditions: SQL[] = [eq(ticketEvents.ticketId, ticketRow.id)];
  if (!includeInternal) {
    const excludeInternalComments = or(
      ne(ticketEvents.eventType, "comment_added"),
      sql`${ticketEvents.newValue} IS DISTINCT FROM 'internal'`
    );
    if (excludeInternalComments) {
      eventConditions.push(excludeInternalComments);
    }
  }

  const [commentRows, eventRows] = await Promise.all([
    db
      .select({
        id: comments.id,
        ticketId: comments.ticketId,
        authorId: comments.authorId,
        authorName: user.name,
        authorRole: user.role,
        body: comments.body,
        isInternal: comments.isInternal,
        createdAt: comments.createdAt,
      })
      .from(comments)
      .innerJoin(user, eq(comments.authorId, user.id))
      .where(and(...commentConditions))
      .orderBy(asc(comments.createdAt), asc(comments.id)),
    db
      .select({
        id: ticketEvents.id,
        ticketId: ticketEvents.ticketId,
        actorId: ticketEvents.actorId,
        actorName: user.name,
        actorRole: user.role,
        eventType: ticketEvents.eventType,
        oldValue: ticketEvents.oldValue,
        newValue: ticketEvents.newValue,
        reason: ticketEvents.reason,
        createdAt: ticketEvents.createdAt,
      })
      .from(ticketEvents)
      .innerJoin(user, eq(ticketEvents.actorId, user.id))
      .where(and(...eventConditions))
      .orderBy(asc(ticketEvents.createdAt), asc(ticketEvents.id)),
  ]);

  return {
    ...ticketRow,
    assigneeName: ticketRow.assigneeName ?? null,
    comments: commentRows,
    events: eventRows,
  };
}

export interface TechnicianOption {
  id: string;
  name: string;
}

export async function listTechnicians(
  caller: SessionUser
): Promise<TechnicianOption[]> {
  if (caller.role !== "technician") {
    return [];
  }
  return db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(eq(user.role, "technician"))
    .orderBy(asc(user.name));
}
