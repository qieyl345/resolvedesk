"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PRIORITIES, PRIORITY_LABELS } from "@/lib/constants";
import {
  assignTicketAction,
  changePriorityAction,
  transitionTicketAction,
  type TicketMutationActionState,
} from "@/server/actions/ticket-actions";
import type { TechnicianOption } from "@/server/queries/ticket-queries";
import type { Role, TicketPriority, TicketStatus } from "@/types";

interface TicketActionsPanelProps {
  ticketId: number;
  status: TicketStatus;
  priority: TicketPriority;
  assigneeId: string | null;
  requesterId: string;
  version: number;
  currentUserId: string;
  currentUserRole: Role;
  technicians: TechnicianOption[];
}

const initialState: TicketMutationActionState = {};
const selectClassName =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50";

function StatusBanner({ state }: { state: TicketMutationActionState }) {
  if (state.error) {
    return (
      <p
        role="alert"
        className="text-xs text-destructive bg-destructive/10 rounded-md px-2.5 py-1.5"
      >
        {state.error}
      </p>
    );
  }
  if (state.success) {
    return (
      <p className="text-xs text-emerald-700 bg-emerald-50 rounded-md px-2.5 py-1.5">
        {state.success}
      </p>
    );
  }
  return null;
}

export function TicketActionsPanel({
  ticketId,
  status,
  priority,
  assigneeId,
  requesterId,
  version,
  currentUserId,
  currentUserRole,
  technicians,
}: TicketActionsPanelProps) {
  const [assignState, assignAction, assignPending] = useActionState(
    assignTicketAction.bind(null, ticketId),
    initialState
  );
  const [priorityState, priorityAction, priorityPending] = useActionState(
    changePriorityAction.bind(null, ticketId),
    initialState
  );
  const [transitionState, transitionAction, transitionPending] = useActionState(
    transitionTicketAction.bind(null, ticketId),
    initialState
  );

  const isTechnician = currentUserRole === "technician";
  const isOwner = requesterId === currentUserId;

  if (status === "closed") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ticket Closed</CardTitle>
          <CardDescription>
            Closed is final. Status, assignment, priority, and comments are
            locked.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const canCloseOrReopen =
    status === "resolved" && (isTechnician || isOwner);

  // Requesters have no actions on open or in_progress tickets
  if (!isTechnician && !canCloseOrReopen) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Actions</CardTitle>
          <CardDescription>
            A technician is reviewing your ticket. You can close or reopen once
            it is resolved.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Actions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {isTechnician && (
          <form action={assignAction} className="space-y-2">
            <input type="hidden" name="version" value={version} />
            <Label htmlFor="assigneeId">Assignee</Label>
            <div className="flex gap-2">
              <select
                id="assigneeId"
                name="assigneeId"
                defaultValue={assigneeId ?? ""}
                disabled={assignPending}
                className={selectClassName}
              >
                {status !== "in_progress" && (
                  <option value="">Unassigned</option>
                )}
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}
                  </option>
                ))}
              </select>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={assignPending}
              >
                {assignPending ? "Saving..." : "Assign"}
              </Button>
            </div>
            <StatusBanner state={assignState} />
          </form>
        )}

        {isTechnician && (status === "open" || status === "in_progress") && (
          <form action={priorityAction} className="space-y-2 pt-3 border-t">
            <input type="hidden" name="version" value={version} />
            <Label htmlFor="priority">Priority (recalculates SLA)</Label>
            <div className="flex gap-2">
              <select
                id="priority"
                name="priority"
                defaultValue={priority}
                disabled={priorityPending}
                className={selectClassName}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={priorityPending}
              >
                {priorityPending ? "Saving..." : "Update"}
              </Button>
            </div>
            <StatusBanner state={priorityState} />
          </form>
        )}

        {isTechnician && status === "open" && (
          <form action={transitionAction} className="space-y-2 pt-3 border-t">
            <input type="hidden" name="version" value={version} />
            <input type="hidden" name="targetStatus" value="in_progress" />
            {!assigneeId && (
              <div className="space-y-1">
                <Label htmlFor="start-assignee">
                  Assign technician to start
                </Label>
                <select
                  id="start-assignee"
                  name="assigneeId"
                  required
                  defaultValue={currentUserId}
                  disabled={transitionPending}
                  className={selectClassName}
                >
                  {technicians.map((tech) => (
                    <option key={tech.id} value={tech.id}>
                      {tech.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <Button
              type="submit"
              className="w-full"
              disabled={transitionPending}
            >
              {transitionPending ? "Starting..." : "Start work"}
            </Button>
            <StatusBanner state={transitionState} />
          </form>
        )}

        {isTechnician && status === "in_progress" && (
          <form action={transitionAction} className="space-y-2 pt-3 border-t">
            <input type="hidden" name="version" value={version} />
            <input type="hidden" name="targetStatus" value="resolved" />
            <Label htmlFor="resolutionComment">
              Resolution summary (posted publicly)
            </Label>
            <textarea
              id="resolutionComment"
              name="resolutionComment"
              required
              minLength={1}
              maxLength={5000}
              rows={3}
              disabled={transitionPending}
              placeholder="Explain what resolved the issue..."
              className="w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            />
            <Button
              type="submit"
              className="w-full"
              disabled={transitionPending}
            >
              {transitionPending ? "Resolving..." : "Resolve ticket"}
            </Button>
            <StatusBanner state={transitionState} />
          </form>
        )}

        {canCloseOrReopen && (
          <div className="space-y-4 pt-3 border-t">
            <form action={transitionAction}>
              <input type="hidden" name="version" value={version} />
              <input type="hidden" name="targetStatus" value="closed" />
              <Button
                type="submit"
                className="w-full"
                disabled={transitionPending}
              >
                {transitionPending ? "Closing..." : "Close ticket"}
              </Button>
            </form>

            <form action={transitionAction} className="space-y-2 pt-3 border-t">
              <input type="hidden" name="version" value={version} />
              <input type="hidden" name="targetStatus" value="in_progress" />
              <Label htmlFor="reopen-reason">Reopen reason (required)</Label>
              <Input
                id="reopen-reason"
                name="reason"
                required
                minLength={1}
                maxLength={1000}
                disabled={transitionPending}
                placeholder="Explain why this needs more work..."
              />
              <Button
                type="submit"
                variant="outline"
                className="w-full"
                disabled={transitionPending}
              >
                {transitionPending ? "Reopening..." : "Reopen ticket"}
              </Button>
              <StatusBanner state={transitionState} />
            </form>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
