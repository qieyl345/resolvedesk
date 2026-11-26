import { NextResponse } from "next/server";
import { verifySameOrigin } from "@/lib/csrf";
import { checkRateLimit } from "@/lib/rate-limit";
import { getServerSession } from "@/lib/session";
import { ticketListQuerySchema } from "@/lib/validators";
import { listTickets } from "@/server/queries/ticket-queries";
import {
  createTicketForUser,
  TicketServiceError,
} from "@/server/services/ticket-service";

export async function GET(request: Request) {
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = ticketListQuerySchema.safeParse({
    q: searchParams.get("q") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    priority: searchParams.get("priority") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    sort: searchParams.get("sort") ?? undefined,
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid query parameters." },
      { status: 400 }
    );
  }

  const result = await listTickets(user, parsed.data);
  return NextResponse.json(result);
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403 }
    );
  }

  const user = await getServerSession();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const rate = await checkRateLimit({
    key: `ticket:create:${user.id}`,
    max: 20,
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const ticket = await createTicketForUser(user, body);
    return NextResponse.json({ ticket }, { status: 201 });
  } catch (err) {
    if (err instanceof TicketServiceError) {
      return NextResponse.json(
        { error: err.message, fieldErrors: err.fieldErrors },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unexpected error creating ticket." },
      { status: 500 }
    );
  }
}
