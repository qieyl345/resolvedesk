import Link from "next/link";
import { notFound } from "next/navigation";
import { TicketActionsPanel } from "@/components/tickets/ticket-actions-panel";
import {
  PriorityBadge,
  SlaBadge,
  StatusBadge,
} from "@/components/tickets/ticket-badges";
import { TicketCommentForm } from "@/components/tickets/ticket-comment-form";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTimeMYT } from "@/lib/format";
import { requireSession } from "@/lib/session";
import {
  getTicketDetail,
  listTechnicians,
} from "@/server/queries/ticket-queries";

interface TicketDetailPageProps {
  params: Promise<{ id: string }>;
}

function formatEventLabel(event: {
  eventType: string;
  oldValue: string | null;
  newValue: string | null;
  reason: string | null;
}): string {
  switch (event.eventType) {
    case "ticket_created":
      return "Ticket created";
    case "status_change":
      return `Status changed from ${event.oldValue ?? "unknown"} to ${event.newValue ?? "unknown"}`;
    case "priority_change":
      return `Priority changed from ${event.oldValue ?? "unknown"} to ${event.newValue ?? "unknown"}`;
    case "assignment_change":
      return `Assignment updated (${event.oldValue ?? "Unassigned"} → ${event.newValue ?? "Unassigned"})`;
    case "comment_added":
      return event.newValue === "internal"
        ? "Added an internal note"
        : "Added a public comment";
    default:
      return event.eventType;
  }
}

export default async function TicketDetailPage({
  params,
}: TicketDetailPageProps) {
  const user = await requireSession();
  const { id } = await params;
  const [ticket, technicians] = await Promise.all([
    getTicketDetail(user, id),
    listTechnicians(user),
  ]);

  if (!ticket) {
    notFound();
  }

  const now = new Date();

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/tickets"
          className="text-sm text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
        >
          ← Back to tickets
        </Link>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold text-muted-foreground">
            {ticket.ticketNumber}
          </span>
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          <SlaBadge ticket={ticket} now={now} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight break-words">
          {ticket.title}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                {ticket.description}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Comments ({ticket.comments.length})
              </CardTitle>
              <CardDescription>
                {user.role === "technician"
                  ? "Includes public replies and technician-only internal notes."
                  : "Public updates on this ticket."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {ticket.comments.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No comments yet.
                </p>
              ) : (
                <ul className="space-y-3">
                  {ticket.comments.map((comment) => (
                    <li
                      key={comment.id}
                      className={
                        comment.isInternal
                          ? "rounded-lg border border-amber-300 bg-amber-50/50 p-3 space-y-1.5"
                          : "rounded-lg border bg-background p-3 space-y-1.5"
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {comment.authorName}
                          </span>
                          <Badge variant="outline">{comment.authorRole}</Badge>
                          {comment.isInternal && (
                            <Badge variant="secondary">Internal note</Badge>
                          )}
                        </div>
                        <span className="text-muted-foreground">
                          {formatDateTimeMYT(comment.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap break-words">
                        {comment.body}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {ticket.status !== "closed" && (
                <TicketCommentForm ticketId={ticket.id} userRole={user.role} />
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <TicketActionsPanel
            key={`${ticket.id}-v${ticket.version}`}
            ticketId={ticket.id}
            status={ticket.status}
            priority={ticket.priority}
            assigneeId={ticket.assigneeId}
            requesterId={ticket.requesterId}
            version={ticket.version}
            currentUserId={user.id}
            currentUserRole={user.role}
            technicians={technicians}
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Category</dt>
                  <dd className="font-medium">{ticket.category}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Requester</dt>
                  <dd className="font-medium">{ticket.requesterName}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Assignee</dt>
                  <dd className="font-medium">
                    {ticket.assigneeName ?? "Unassigned"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Created</dt>
                  <dd className="text-right">
                    {formatDateTimeMYT(ticket.createdAt)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">SLA Due</dt>
                  <dd className="text-right font-medium">
                    {formatDateTimeMYT(ticket.dueAt)}
                  </dd>
                </div>
                {ticket.resolvedAt && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Resolved</dt>
                    <dd className="text-right">
                      {formatDateTimeMYT(ticket.resolvedAt)}
                    </dd>
                  </div>
                )}
                {ticket.closedAt && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Closed</dt>
                    <dd className="text-right">
                      {formatDateTimeMYT(ticket.closedAt)}
                    </dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Activity Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              {ticket.events.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No activity recorded.
                </p>
              ) : (
                <ol className="space-y-3 text-sm">
                  {ticket.events.map((ev) => (
                    <li
                      key={ev.id}
                      className="border-l-2 border-muted pl-3 space-y-0.5"
                    >
                      <p className="font-medium">{formatEventLabel(ev)}</p>
                      {ev.reason && (
                        <p className="text-xs text-muted-foreground">
                          Reason: {ev.reason}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {ev.actorName} · {formatDateTimeMYT(ev.createdAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
