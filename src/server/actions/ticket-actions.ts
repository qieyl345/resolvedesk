"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkRateLimit } from "@/lib/rate-limit";
import { getServerSession } from "@/lib/session";
import {
  addCommentForUser,
  assignTicketForUser,
  changePriorityForUser,
  createTicketForUser,
  TicketServiceError,
  transitionTicketForUser,
} from "@/server/services/ticket-service";

export interface CreateTicketActionState {
  error?: string;
  fieldErrors?: {
    title?: string[];
    description?: string[];
    category?: string[];
  };
}

export interface TicketMutationActionState {
  error?: string;
  success?: string;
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

function revalidateTicketRoutes(ticketId: number) {
  revalidatePath(`/tickets/${ticketId}`);
  revalidatePath("/tickets");
  revalidatePath("/dashboard");
}

function toMutationError(err: unknown, fallback: string): TicketMutationActionState {
  if (err instanceof TicketServiceError) {
    return { error: err.message };
  }
  return { error: fallback };
}

export async function assignTicketAction(
  ticketId: number,
  _prevState: TicketMutationActionState,
  formData: FormData
): Promise<TicketMutationActionState> {
  const user = await getServerSession();
  if (!user) {
    redirect("/sign-in");
  }

  try {
    await assignTicketForUser(user, ticketId, {
      assigneeId: formData.get("assigneeId"),
      version: formData.get("version"),
    });
  } catch (err) {
    return toMutationError(err, "Could not update assignee.");
  }

  revalidateTicketRoutes(ticketId);
  return { success: "Assignee updated." };
}

export async function changePriorityAction(
  ticketId: number,
  _prevState: TicketMutationActionState,
  formData: FormData
): Promise<TicketMutationActionState> {
  const user = await getServerSession();
  if (!user) {
    redirect("/sign-in");
  }

  try {
    await changePriorityForUser(user, ticketId, {
      priority: formData.get("priority"),
      version: formData.get("version"),
    });
  } catch (err) {
    return toMutationError(err, "Could not update priority.");
  }

  revalidateTicketRoutes(ticketId);
  return { success: "Priority updated and SLA recalculated." };
}

export async function transitionTicketAction(
  ticketId: number,
  _prevState: TicketMutationActionState,
  formData: FormData
): Promise<TicketMutationActionState> {
  const user = await getServerSession();
  if (!user) {
    redirect("/sign-in");
  }

  try {
    await transitionTicketForUser(user, ticketId, {
      targetStatus: formData.get("targetStatus"),
      version: formData.get("version"),
      assigneeId: formData.get("assigneeId") ?? undefined,
      resolutionComment: formData.get("resolutionComment") ?? undefined,
      reason: formData.get("reason") ?? undefined,
    });
  } catch (err) {
    return toMutationError(err, "Could not update ticket status.");
  }

  revalidateTicketRoutes(ticketId);
  return { success: "Ticket status updated." };
}

export async function addCommentAction(
  ticketId: number,
  _prevState: TicketMutationActionState,
  formData: FormData
): Promise<TicketMutationActionState> {
  const user = await getServerSession();
  if (!user) {
    redirect("/sign-in");
  }

  const rate = await checkRateLimit({
    key: `comment:create:${user.id}`,
    max: 30,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return {
      error: `Too many comments posted recently. Please wait ${rate.retryAfterSeconds} seconds.`,
    };
  }

  try {
    await addCommentForUser(user, ticketId, {
      body: formData.get("body"),
      isInternal: formData.get("isInternal") === "on",
    });
  } catch (err) {
    return toMutationError(err, "Could not post comment.");
  }

  revalidateTicketRoutes(ticketId);
  return { success: "Comment added." };
}
