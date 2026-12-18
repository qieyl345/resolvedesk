import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorization";
import { buildTicketsCsv } from "@/lib/csv";
import { parseDashboardRange } from "@/lib/dashboard";
import { getServerSession } from "@/lib/session";
import { getTicketsForCsvExport } from "@/server/queries/dashboard-queries";

export async function GET(request: Request) {
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const authResult = authorize({ user, action: "export:csv" });
  if (!authResult.allowed) {
    return NextResponse.json(
      { error: authResult.reason || "Forbidden" },
      { status: authResult.statusCode }
    );
  }

  const { searchParams } = new URL(request.url);
  const range = parseDashboardRange(searchParams.get("range") ?? undefined);
  const now = new Date();
  const rows = await getTicketsForCsvExport(user, range, now);
  const csv = buildTicketsCsv(rows, now);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="resolvedesk-tickets-${range}d.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
