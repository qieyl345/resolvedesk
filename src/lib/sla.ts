import { SLA_TARGET_MS } from "@/lib/constants";
import type { TicketPriority, TicketStatus } from "@/types";

export type SlaStatus = "met" | "missed" | "breached" | "due_soon" | "on_track";

export interface SlaTicketInput {
  status: TicketStatus;
  priority: TicketPriority;
  createdAt?: Date;
  dueAt: Date;
  resolvedAt: Date | null;
}

/**
 * Calculates the SLA deadline from creation time and priority target.
 * Runs 24/7 with no business-hours pause.
 */
export function calculateDueAt(
  createdAt: Date,
  priority: TicketPriority
): Date {
  return new Date(createdAt.getTime() + SLA_TARGET_MS[priority]);
}

/**
 * Recalculates due_at from the original created_at when priority changes.
 */
export function recalculateDueAt(
  originalCreatedAt: Date,
  newPriority: TicketPriority
): Date {
  return calculateDueAt(originalCreatedAt, newPriority);
}

export function isUnresolved(status: TicketStatus): boolean {
  return status === "open" || status === "in_progress";
}

/**
 * An unresolved ticket is breached strictly when current time > due_at.
 * At the exact deadline (now === due_at), it is not yet breached.
 */
export function isBreached(
  ticket: Pick<SlaTicketInput, "status" | "dueAt">,
  now: Date
): boolean {
  if (!isUnresolved(ticket.status)) {
    return false;
  }
  return now.getTime() > ticket.dueAt.getTime();
}

/**
 * A resolved or closed ticket met SLA when resolved_at <= due_at.
 * Returns null if the ticket has no resolvedAt timestamp (unresolved).
 */
export function metSla(
  ticket: Pick<SlaTicketInput, "status" | "dueAt" | "resolvedAt">
): boolean | null {
  if (isUnresolved(ticket.status) || !ticket.resolvedAt) {
    return null;
  }
  return ticket.resolvedAt.getTime() <= ticket.dueAt.getTime();
}

/**
 * Due soon means unresolved, not breached, and <= 25% of target time remains.
 */
export function isDueSoon(
  ticket: Pick<SlaTicketInput, "status" | "priority" | "dueAt">,
  now: Date
): boolean {
  if (!isUnresolved(ticket.status)) {
    return false;
  }
  const remainingMs = ticket.dueAt.getTime() - now.getTime();
  if (remainingMs < 0) {
    return false;
  }
  const thresholdMs = SLA_TARGET_MS[ticket.priority] * 0.25;
  return remainingMs <= thresholdMs;
}

export function getSlaStatus(ticket: SlaTicketInput, now: Date): SlaStatus {
  if (!isUnresolved(ticket.status)) {
    const met = metSla(ticket);
    return met === false ? "missed" : "met";
  }
  if (isBreached(ticket, now)) {
    return "breached";
  }
  if (isDueSoon(ticket, now)) {
    return "due_soon";
  }
  return "on_track";
}
