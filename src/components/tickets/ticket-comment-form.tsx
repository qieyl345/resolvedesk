"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  addCommentAction,
  type TicketMutationActionState,
} from "@/server/actions/ticket-actions";
import type { Role } from "@/types";

interface TicketCommentFormProps {
  ticketId: number;
  userRole: Role;
}

const initialState: TicketMutationActionState = {};

export function TicketCommentForm({
  ticketId,
  userRole,
}: TicketCommentFormProps) {
  const boundAction = addCommentAction.bind(null, ticketId);
  const [state, formAction, pending] = useActionState(boundAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) {
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="space-y-3 pt-4 border-t">
      <div className="space-y-1.5">
        <Label htmlFor="comment-body">Add a comment</Label>
        <textarea
          id="comment-body"
          name="body"
          required
          minLength={1}
          maxLength={5000}
          rows={3}
          disabled={pending}
          placeholder={
            userRole === "technician"
              ? "Write a public reply or check Internal note below..."
              : "Write a public reply for the technician..."
          }
          className="w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
        />
      </div>

      {userRole === "technician" && (
        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <input
            type="checkbox"
            name="isInternal"
            disabled={pending}
            className="h-4 w-4 rounded border-input"
          />
          <span>Internal note (visible to technicians only)</span>
        </label>
      )}

      {state.error && (
        <p
          role="alert"
          className="text-xs text-destructive bg-destructive/10 rounded-md px-3 py-2"
        >
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="text-xs text-emerald-700 bg-emerald-50 rounded-md px-3 py-2">
          {state.success}
        </p>
      )}

      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Posting..." : "Post comment"}
        </Button>
      </div>
    </form>
  );
}
