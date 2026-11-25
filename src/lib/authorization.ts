import type { SessionUser, TicketAuthContext, TicketStatus } from "@/types";

export type AuthAction =
  | "ticket:create"
  | "ticket:list"
  | "ticket:view"
  | "ticket:assign"
  | "ticket:change_priority"
  | "ticket:transition"
  | "comment:create"
  | "comment:create_internal"
  | "comment:view_internal"
  | "dashboard:view"
  | "export:csv";

export interface AuthorizeInput {
  user: SessionUser | null | undefined;
  action: AuthAction;
  ticket?: TicketAuthContext;
  targetStatus?: TicketStatus;
  targetAssigneeId?: string | null;
  isInternalComment?: boolean;
}

export interface AuthorizeResult {
  allowed: boolean;
  statusCode: 200 | 401 | 403 | 404 | 422;
  reason?: string;
}

function allow(): AuthorizeResult {
  return { allowed: true, statusCode: 200 };
}

function deny(
  statusCode: 401 | 403 | 404 | 422,
  reason: string
): AuthorizeResult {
  return { allowed: false, statusCode, reason };
}

/**
 * Single shared authorization layer for ResolveDesk.
 * Every Server Action, Route Handler, and query guard calls this function.
 *
 * Hard rules enforced here:
 * - Unauthenticated requests are rejected with 401.
 * - Requesters accessing another user's ticket receive 404 (not 403)
 *   so ticket existence is never leaked.
 * - Closed tickets reject all mutations (assign, priority, transition, comment).
 */
export function authorize(input: AuthorizeInput): AuthorizeResult {
  const { user, action, ticket, targetStatus, targetAssigneeId, isInternalComment } =
    input;

  if (!user) {
    return deny(401, "Authentication required.");
  }

  const isTechnician = user.role === "technician";
  const isRequester = user.role === "requester";

  switch (action) {
    case "ticket:create":
    case "ticket:list":
      return allow();

    case "dashboard:view":
    case "export:csv":
    case "comment:view_internal":
    case "comment:create_internal":
      return isTechnician
        ? allow()
        : deny(403, "Only technicians can perform this action.");

    case "ticket:view": {
      if (!ticket) {
        return deny(404, "Ticket not found.");
      }
      if (isTechnician || ticket.requesterId === user.id) {
        return allow();
      }
      // Return 404 so requesters cannot distinguish another user's ticket from a missing ID
      return deny(404, "Ticket not found.");
    }

    case "ticket:assign": {
      if (!isTechnician) {
        return deny(403, "Only technicians can assign tickets.");
      }
      if (!ticket) {
        return deny(404, "Ticket not found.");
      }
      if (ticket.status === "closed") {
        return deny(422, "Closed tickets cannot be modified.");
      }
      if (ticket.status === "in_progress" && targetAssigneeId === null) {
        return deny(422, "An in-progress ticket cannot be unassigned.");
      }
      return allow();
    }

    case "ticket:change_priority": {
      if (!isTechnician) {
        return deny(403, "Only technicians can change ticket priority.");
      }
      if (!ticket) {
        return deny(404, "Ticket not found.");
      }
      if (ticket.status !== "open" && ticket.status !== "in_progress") {
        return deny(
          422,
          "Priority can only be changed while a ticket is open or in progress."
        );
      }
      return allow();
    }

    case "ticket:transition": {
      if (!ticket) {
        return deny(404, "Ticket not found.");
      }
      if (isRequester && ticket.requesterId !== user.id) {
        return deny(404, "Ticket not found.");
      }
      if (ticket.status === "closed") {
        return deny(422, "Closed tickets cannot be modified.");
      }
      if (!targetStatus) {
        return deny(422, "Target status is required.");
      }

      const from = ticket.status;
      if (from === "open" && targetStatus === "in_progress") {
        return isTechnician
          ? allow()
          : deny(403, "Only technicians can start work on a ticket.");
      }
      if (from === "in_progress" && targetStatus === "resolved") {
        return isTechnician
          ? allow()
          : deny(403, "Only technicians can resolve a ticket.");
      }
      if (from === "resolved" && targetStatus === "closed") {
        return allow();
      }
      if (from === "resolved" && targetStatus === "in_progress") {
        return allow();
      }

      return deny(
        422,
        `Transition from ${from} to ${targetStatus} is not allowed.`
      );
    }

    case "comment:create": {
      if (!ticket) {
        return deny(404, "Ticket not found.");
      }
      if (isRequester && ticket.requesterId !== user.id) {
        return deny(404, "Ticket not found.");
      }
      if (ticket.status === "closed") {
        return deny(422, "Closed tickets cannot be commented on.");
      }
      if (isInternalComment && !isTechnician) {
        return deny(403, "Only technicians can post internal notes.");
      }
      return allow();
    }
  }
}

export function canViewInternalNotes(user: SessionUser | null | undefined): boolean {
  return authorize({ user, action: "comment:view_internal" }).allowed;
}
