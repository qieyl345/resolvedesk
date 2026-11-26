import {
  PRIORITY_BADGE_META,
  SLA_BADGE_META,
  STATUS_BADGE_META,
} from "@/lib/format";
import { getSlaStatus, type SlaTicketInput } from "@/lib/sla";
import { cn } from "@/lib/utils";
import type { TicketPriority, TicketStatus } from "@/types";

export function StatusBadge({ status }: { status: TicketStatus }) {
  const meta = STATUS_BADGE_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        meta.className
      )}
    >
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  const meta = PRIORITY_BADGE_META[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        meta.className
      )}
    >
      {meta.label}
    </span>
  );
}

export function SlaBadge({
  ticket,
  now,
}: {
  ticket: SlaTicketInput;
  now: Date;
}) {
  const slaStatus = getSlaStatus(ticket, now);
  const meta = SLA_BADGE_META[slaStatus];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        meta.className
      )}
    >
      {meta.label}
    </span>
  );
}
