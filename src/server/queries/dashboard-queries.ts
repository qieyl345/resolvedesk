import { and, desc, eq, gte, lte } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { tickets, user } from "@/db/schema";
import { authorize } from "@/lib/authorization";
import type { CsvTicketRow } from "@/lib/csv";
import {
  computeDashboardMetrics,
  getDashboardRangeBounds,
  type DashboardMetrics,
  type DashboardRange,
} from "@/lib/dashboard";
import type { SessionUser } from "@/types";

export class DashboardAuthError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function getDashboardMetricsForUser(
  caller: SessionUser,
  rangeDays: DashboardRange,
  now: Date = new Date()
): Promise<DashboardMetrics> {
  const authResult = authorize({ user: caller, action: "dashboard:view" });
  if (!authResult.allowed) {
    throw new DashboardAuthError(
      authResult.statusCode,
      authResult.reason || "Forbidden"
    );
  }

  const rows = await db
    .select({
      id: tickets.id,
      category: tickets.category,
      priority: tickets.priority,
      status: tickets.status,
      createdAt: tickets.createdAt,
      dueAt: tickets.dueAt,
      resolvedAt: tickets.resolvedAt,
    })
    .from(tickets);

  return computeDashboardMetrics(rows, rangeDays, now);
}

export async function getTicketsForCsvExport(
  caller: SessionUser,
  rangeDays: DashboardRange,
  now: Date = new Date()
): Promise<CsvTicketRow[]> {
  const authResult = authorize({ user: caller, action: "export:csv" });
  if (!authResult.allowed) {
    throw new DashboardAuthError(
      authResult.statusCode,
      authResult.reason || "Forbidden"
    );
  }

  const { startUtc, endUtc } = getDashboardRangeBounds(rangeDays, now);
  const requesterUser = alias(user, "requester_user");
  const assigneeUser = alias(user, "assignee_user");

  const rows = await db
    .select({
      ticketNumber: tickets.ticketNumber,
      title: tickets.title,
      category: tickets.category,
      priority: tickets.priority,
      status: tickets.status,
      requesterName: requesterUser.name,
      assigneeName: assigneeUser.name,
      createdAt: tickets.createdAt,
      dueAt: tickets.dueAt,
      resolvedAt: tickets.resolvedAt,
      closedAt: tickets.closedAt,
    })
    .from(tickets)
    .innerJoin(requesterUser, eq(tickets.requesterId, requesterUser.id))
    .leftJoin(assigneeUser, eq(tickets.assigneeId, assigneeUser.id))
    .where(and(gte(tickets.createdAt, startUtc), lte(tickets.createdAt, endUtc)))
    .orderBy(desc(tickets.createdAt), desc(tickets.id));

  return rows.map((r) => ({
    ...r,
    assigneeName: r.assigneeName ?? null,
  }));
}
