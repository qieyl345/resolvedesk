import { recalculateDueAt } from "@/lib/sla";
import type { TicketPriority, TicketStatus } from "@/types";

export interface TransitionTicketState {
  status: TicketStatus;
  assigneeId: string | null;
  createdAt: Date;
  dueAt: Date;
  resolvedAt: Date | null;
  closedAt: Date | null;
}

export interface TransitionInput {
  targetStatus: TicketStatus;
  assigneeId?: string | null;
  resolutionComment?: string;
  reason?: string;
}

export type TransitionValidationResult =
  | {
      valid: true;
      fromStatus: TicketStatus;
      toStatus: TicketStatus;
      nextAssigneeId: string | null;
      nextResolvedAt: Date | null;
      nextClosedAt: Date | null;
      resolutionComment?: string;
      reason?: string;
    }
  | {
      valid: false;
      error: string;
    };

export type AssignmentValidationResult =
  | { valid: true }
  | { valid: false; error: string };

export type PriorityValidationResult =
  | { valid: true; nextDueAt: Date }
  | { valid: false; error: string };

/**
 * Pure status transition validator. Rejects all transitions except:
 * - open -> in_progress (requires assignee)
 * - in_progress -> resolved (requires public resolution comment)
 * - resolved -> closed
 * - resolved -> in_progress (reopen, requires reason; clears resolvedAt; keeps assignee & dueAt)
 */
export function validateTransition(
  ticket: TransitionTicketState,
  input: TransitionInput,
  now: Date
): TransitionValidationResult {
  const from = ticket.status;
  const to = input.targetStatus;

  if (from === "closed") {
    return { valid: false, error: "Closed tickets cannot be modified." };
  }

  if (from === "open" && to === "in_progress") {
    const nextAssigneeId =
      input.assigneeId !== undefined ? input.assigneeId : ticket.assigneeId;
    if (!nextAssigneeId || nextAssigneeId.trim().length === 0) {
      return {
        valid: false,
        error: "Starting a ticket requires an assignee.",
      };
    }
    return {
      valid: true,
      fromStatus: from,
      toStatus: to,
      nextAssigneeId,
      nextResolvedAt: ticket.resolvedAt,
      nextClosedAt: ticket.closedAt,
    };
  }

  if (from === "in_progress" && to === "resolved") {
    const comment = input.resolutionComment?.trim() ?? "";
    if (comment.length === 0) {
      return {
        valid: false,
        error: "Resolving a ticket requires a public resolution comment.",
      };
    }
    return {
      valid: true,
      fromStatus: from,
      toStatus: to,
      nextAssigneeId: ticket.assigneeId,
      nextResolvedAt: now,
      nextClosedAt: null,
      resolutionComment: comment,
    };
  }

  if (from === "resolved" && to === "closed") {
    return {
      valid: true,
      fromStatus: from,
      toStatus: to,
      nextAssigneeId: ticket.assigneeId,
      nextResolvedAt: ticket.resolvedAt,
      nextClosedAt: now,
    };
  }

  if (from === "resolved" && to === "in_progress") {
    const reason = input.reason?.trim() ?? "";
    if (reason.length === 0) {
      return {
        valid: false,
        error: "Reopening a ticket requires a reason.",
      };
    }
    return {
      valid: true,
      fromStatus: from,
      toStatus: to,
      nextAssigneeId: ticket.assigneeId,
      nextResolvedAt: null,
      nextClosedAt: null,
      reason,
    };
  }

  return {
    valid: false,
    error: `Transition from ${from} to ${to} is not allowed.`,
  };
}

export function validateAssignment(
  ticket: Pick<TransitionTicketState, "status">,
  targetAssigneeId: string | null
): AssignmentValidationResult {
  if (ticket.status === "closed") {
    return { valid: false, error: "Closed tickets cannot be reassigned." };
  }
  if (ticket.status === "in_progress" && targetAssigneeId === null) {
    return {
      valid: false,
      error: "An in-progress ticket cannot be unassigned.",
    };
  }
  return { valid: true };
}

export function validatePriorityChange(
  ticket: Pick<TransitionTicketState, "status" | "createdAt">,
  newPriority: TicketPriority
): PriorityValidationResult {
  if (ticket.status !== "open" && ticket.status !== "in_progress") {
    return {
      valid: false,
      error:
        "Priority can only be changed while a ticket is open or in progress.",
    };
  }
  return {
    valid: true,
    nextDueAt: recalculateDueAt(ticket.createdAt, newPriority),
  };
}
