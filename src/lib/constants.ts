export const ROLES = ["requester", "technician"] as const;
export type Role = (typeof ROLES)[number];

export const CATEGORIES = [
  "Hardware",
  "Software",
  "Network",
  "Printer",
  "Account",
] as const;
export type TicketCategory = (typeof CATEGORIES)[number];

export const PRIORITIES = ["P1", "P2", "P3", "P4"] as const;
export type TicketPriority = (typeof PRIORITIES)[number];

export const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
export type TicketStatus = (typeof STATUSES)[number];

export const EVENT_TYPES = [
  "ticket_created",
  "status_change",
  "priority_change",
  "assignment_change",
  "comment_added",
] as const;
export type TicketEventType = (typeof EVENT_TYPES)[number];

export const DEFAULT_PRIORITY: TicketPriority = "P3";
export const DEFAULT_STATUS: TicketStatus = "open";

export const SLA_TARGET_HOURS: Record<TicketPriority, number> = {
  P1: 4,
  P2: 8,
  P3: 24,
  P4: 72,
};

export const SLA_TARGET_MS: Record<TicketPriority, number> = {
  P1: 4 * 60 * 60 * 1000,
  P2: 8 * 60 * 60 * 1000,
  P3: 24 * 60 * 60 * 1000,
  P4: 72 * 60 * 60 * 1000,
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  P1: "P1 Critical (4h)",
  P2: "P2 High (8h)",
  P3: "P3 Medium (24h)",
  P4: "P4 Low (72h)",
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In Progress",
  resolved: "Resolved",
  closed: "Closed",
};

export const DISPLAY_TIMEZONE = "Asia/Kuala_Lumpur";

export const DEMO_PASSWORD = "DemoUser2026!";

export interface DemoAccountSpec {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export const DEMO_ACCOUNTS: readonly DemoAccountSpec[] = [
  {
    id: "demo-req-1",
    name: "Amira Zainal",
    email: "amira.zainal@resolvedesk.demo",
    role: "requester",
  },
  {
    id: "demo-req-2",
    name: "Daniel Tan",
    email: "daniel.tan@resolvedesk.demo",
    role: "requester",
  },
  {
    id: "demo-tech-1",
    name: "Farah Nordin",
    email: "farah.nordin@resolvedesk.demo",
    role: "technician",
  },
  {
    id: "demo-tech-2",
    name: "Kevin Lim",
    email: "kevin.lim@resolvedesk.demo",
    role: "technician",
  },
] as const;
