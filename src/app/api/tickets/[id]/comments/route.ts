import { NextResponse } from "next/server";
import {
  parsePositiveIntId,
  requireApiMutationContext,
  serviceErrorResponse,
} from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";
import { addCommentForUser } from "@/server/services/ticket-service";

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

  const rate = await checkRateLimit({
    key: `comment:create:${ctx.user.id}`,
    max: 30,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit exceeded. Try again in ${rate.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  try {
    const comment = await addCommentForUser(ctx.user, ticketId, ctx.body);
    return NextResponse.json({ comment }, { status: 201 });
  } catch (err) {
    return serviceErrorResponse(err, "Unexpected error posting comment.");
  }
}
