import { DISPLAY_TIMEZONE } from "@/lib/constants";
import type { SlaStatus } from "@/lib/sla";
import type { TicketPriority, TicketStatus } from "@/types";

const mytFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: DISPLAY_TIMEZONE,
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDateTimeMYT(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return `${mytFormatter.format(date)} MYT`;
}

export const SLA_BADGE_META: Record<
  SlaStatus,
  { label: string; className: string }
> = {
  on_track: {
    label: "SLA: On track",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  due_soon: {
    label: "SLA: Due soon",
    className: "bg-amber-50 text-amber-800 border-amber-300",
  },
  breached: {
    label: "SLA: Breached",
    className: "bg-red-50 text-red-800 border-red-300",
  },
  met: {
    label: "SLA: Met",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  missed: {
    label: "SLA: Missed",
    className: "bg-red-50 text-red-800 border-red-300",
  },
};

export const STATUS_BADGE_META: Record<
  TicketStatus,
  { label: string; className: string }
> = {
  open: {
    label: "Open",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  in_progress: {
    label: "In Progress",
    className: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  resolved: {
    label: "Resolved",
    className: "bg-teal-50 text-teal-800 border-teal-200",
  },
  closed: {
    label: "Closed",
    className: "bg-zinc-100 text-zinc-700 border-zinc-300",
  },
};

export const PRIORITY_BADGE_META: Record<
  TicketPriority,
  { label: string; className: string }
> = {
  P1: {
    label: "P1 Critical",
    className: "bg-red-50 text-red-800 border-red-300",
  },
  P2: {
    label: "P2 High",
    className: "bg-orange-50 text-orange-800 border-orange-300",
  },
  P3: {
    label: "P3 Medium",
    className: "bg-slate-100 text-slate-800 border-slate-300",
  },
  P4: {
    label: "P4 Low",
    className: "bg-zinc-50 text-zinc-600 border-zinc-200",
  },
};
