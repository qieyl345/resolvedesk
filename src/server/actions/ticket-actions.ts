"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkRateLimit } from "@/lib/rate-limit";
import { getServerSession } from "@/lib/session";
import {
  createTicketForUser,
  TicketServiceError,
} from "@/server/services/ticket-service";

export interface CreateTicketActionState {
  error?: string;
  fieldErrors?: {
    title?: string[];
    description?: string[];
    category?: string[];
  };
}

export async function createTicketAction(
  _prevState: CreateTicketActionState,
  formData: FormData
): Promise<CreateTicketActionState> {
  const user = await getServerSession();
  if (!user) {
    redirect("/sign-in");
  }

  const rate = await checkRateLimit({
    key: `ticket:create:${user.id}`,
    max: 20,
    windowMs: 60_000,
  });

  if (!rate.allowed) {
    return {
      error: `Too many tickets created recently. Please wait ${rate.retryAfterSeconds} seconds and try again.`,
    };
  }

  let createdId: number;
  try {
    const ticket = await createTicketForUser(user, {
      title: formData.get("title"),
      description: formData.get("description"),
      category: formData.get("category"),
    });
    createdId = ticket.id;
  } catch (err) {
    if (err instanceof TicketServiceError) {
      return {
        error: err.message,
        fieldErrors: err.fieldErrors,
      };
    }
    return { error: "Could not create ticket. Please try again." };
  }

  revalidatePath("/tickets");
  redirect(`/tickets/${createdId}`);
}
