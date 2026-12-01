import { NextResponse } from "next/server";
import {
  parsePositiveIntId,
  requireApiMutationContext,
  serviceErrorResponse,
} from "@/lib/api-helpers";
import { transitionTicketForUser } from "@/server/services/ticket-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ticketId = parsePositiveIntId(id);
  if (!ticketId) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }

  const ctx = await requireApiMutationContext(request);
  if (!ctx.ok) {
    return ctx.response;
  }

  try {
    const ticket = await transitionTicketForUser(ctx.user, ticketId, ctx.body);
    return NextResponse.json({ ticket });
  } catch (err) {
    return serviceErrorResponse(err, "Unexpected error updating status.");
  }
}
