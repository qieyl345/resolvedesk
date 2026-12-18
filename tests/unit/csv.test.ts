import { describe, it, expect } from "vitest";
import {
  buildTicketsCsv,
  escapeCsvCell,
  neutralizeSpreadsheetFormula,
} from "@/lib/csv";

describe("CSV escaping and formula injection protection", () => {
  it("neutralizes spreadsheet formula prefixes including leading whitespace", () => {
    expect(neutralizeSpreadsheetFormula("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(neutralizeSpreadsheetFormula("+cmd|' /C calc'!A0")).toBe(
      "'+cmd|' /C calc'!A0"
    );
    expect(neutralizeSpreadsheetFormula("-1+1")).toBe("'-1+1");
    expect(neutralizeSpreadsheetFormula("@SUM(1+1)")).toBe("'@SUM(1+1)");
    expect(neutralizeSpreadsheetFormula("\t=1+1")).toBe("'\t=1+1");
    expect(neutralizeSpreadsheetFormula("\r=1+1")).toBe("'\r=1+1");
    expect(neutralizeSpreadsheetFormula("  =HYPERLINK()")).toBe(
      "'  =HYPERLINK()"
    );
    expect(neutralizeSpreadsheetFormula("Normal ticket title")).toBe(
      "Normal ticket title"
    );
  });

  it("escapes commas, double quotes, and newlines per RFC 4180", () => {
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell('Printer "Tray 2", jammed')).toBe(
      '"Printer ""Tray 2"", jammed"'
    );
    expect(escapeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell('=1+1, "test"')).toBe('"\'=1+1, ""test"""');
  });

  it("builds CSV without comments or internal notes and formats MYT timestamps", () => {
    const csv = buildTicketsCsv(
      [
        {
          ticketNumber: "RD-0001",
          title: '=cmd|" /C calc"!A0, urgent',
          category: "Printer",
          priority: "P1",
          status: "open",
          requesterName: "Amira Zainal",
          assigneeName: null,
          createdAt: new Date("2026-12-01T00:00:00.000Z"),
          dueAt: new Date("2026-12-01T04:00:00.000Z"),
          resolvedAt: null,
          closedAt: null,
        },
      ],
      new Date("2026-12-01T03:30:00.000Z")
    );

    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(
      "ticket_number,title,category,priority,status,requester_name,assignee_name,created_at_myt,due_at_myt,resolved_at_myt,closed_at_myt,sla_status"
    );
    expect(lines[1]).toContain('"\'=cmd|"" /C calc""!A0, urgent"');
    expect(lines[1]).toContain("Unassigned");
    expect(lines[1]).toContain("MYT");
    expect(lines[1]).toContain("due_soon");
  });
});
