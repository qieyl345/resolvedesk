import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/session";
import { getTicketDetail } from "@/server/queries/ticket-queries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const ticket = await getTicketDetail(user, id);

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }

  return NextResponse.json({ ticket });
}
