import { formatDateTimeMYT } from "@/lib/format";
import { getSlaStatus } from "@/lib/sla";
import type { TicketCategory, TicketPriority, TicketStatus } from "@/types";

export interface CsvTicketRow {
  ticketNumber: string;
  title: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  requesterName: string;
  assigneeName: string | null;
  createdAt: Date;
  dueAt: Date;
  resolvedAt: Date | null;
  closedAt: Date | null;
}

const FORMULA_INJECTION_REGEX = /^[\t\r ]*[=+\-@]|^[\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (OWASP CSV Injection) by prefixing
 * a single quote when a cell starts with =, +, -, @, tab, or CR (even after spaces).
 */
export function neutralizeSpreadsheetFormula(value: string): string {
  if (FORMULA_INJECTION_REGEX.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function escapeCsvCell(
  value: string | number | null | undefined
): string {
  if (value === null || value === undefined) {
    return "";
  }
  const safe = neutralizeSpreadsheetFormula(String(value));
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

const CSV_HEADERS = [
  "ticket_number",
  "title",
  "category",
  "priority",
  "status",
  "requester_name",
  "assignee_name",
  "created_at_myt",
  "due_at_myt",
  "resolved_at_myt",
  "closed_at_myt",
  "sla_status",
] as const;

export function buildTicketsCsv(rows: CsvTicketRow[], now: Date): string {
  const lines: string[] = [CSV_HEADERS.join(",")];

  for (const row of rows) {
    const slaStatus = getSlaStatus(
      {
        status: row.status,
        priority: row.priority,
        dueAt: row.dueAt,
        resolvedAt: row.resolvedAt,
      },
      now
    );

    const cells = [
      row.ticketNumber,
      row.title,
      row.category,
      row.priority,
      row.status,
      row.requesterName,
      row.assigneeName ?? "Unassigned",
      formatDateTimeMYT(row.createdAt),
      formatDateTimeMYT(row.dueAt),
      row.resolvedAt ? formatDateTimeMYT(row.resolvedAt) : "",
      row.closedAt ? formatDateTimeMYT(row.closedAt) : "",
      slaStatus,
    ];

    lines.push(cells.map(escapeCsvCell).join(","));
  }

  return `${lines.join("\r\n")}\r\n`;
}
