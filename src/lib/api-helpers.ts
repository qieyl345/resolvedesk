import { NextResponse } from "next/server";
import { verifySameOrigin } from "@/lib/csrf";
import { getServerSession } from "@/lib/session";
import { TicketServiceError } from "@/server/services/ticket-service";
import type { SessionUser } from "@/types";

export function parsePositiveIntId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export async function requireApiMutationContext(
  request: Request
): Promise<
  | { ok: true; user: SessionUser; body: unknown }
  | { ok: false; response: NextResponse }
> {
  if (!verifySameOrigin(request)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid request origin." },
        { status: 403 }
      ),
    };
  }

  const user = await getServerSession();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid JSON body." },
        { status: 400 }
      ),
    };
  }

  return { ok: true, user, body };
}

export function serviceErrorResponse(err: unknown, fallbackMessage: string) {
  if (err instanceof TicketServiceError) {
    return NextResponse.json(
      { error: err.message, fieldErrors: err.fieldErrors },
      { status: err.statusCode }
    );
  }
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
