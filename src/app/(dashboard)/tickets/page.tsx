import Link from "next/link";
import {
  PriorityBadge,
  SlaBadge,
  StatusBadge,
} from "@/components/tickets/ticket-badges";
import { TicketsFilters } from "@/components/tickets/tickets-filters";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTimeMYT } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { ticketListQuerySchema } from "@/lib/validators";
import { listTickets } from "@/server/queries/ticket-queries";

interface TicketsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

function buildPageHref(
  params: Record<string, string | undefined>,
  targetPage: number
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value && value !== "all") {
      qs.set(key, value);
    }
  }
  if (targetPage > 1) {
    qs.set("page", String(targetPage));
  }
  const str = qs.toString();
  return str ? `/tickets?${str}` : "/tickets";
}

export default async function TicketsPage({ searchParams }: TicketsPageProps) {
  const user = await requireSession();
  const raw = await searchParams;

  const parsed = ticketListQuerySchema.parse({
    q: firstParam(raw.q),
    status: firstParam(raw.status),
    priority: firstParam(raw.priority),
    category: firstParam(raw.category),
    sort: firstParam(raw.sort),
    page: firstParam(raw.page),
    pageSize: firstParam(raw.pageSize),
  });

  const result = await listTickets(user, parsed);
  const now = new Date();

  const currentUrlParams: Record<string, string | undefined> = {
    q: parsed.q,
    status: parsed.status,
    priority: parsed.priority,
    category: parsed.category,
    sort: parsed.sort !== "newest" ? parsed.sort : undefined,
  };

  const hasAnyFilter = Boolean(
    parsed.q || parsed.status || parsed.priority || parsed.category
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {user.role === "technician" ? "All Tickets" : "My Tickets"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {result.totalCount}{" "}
            {result.totalCount === 1 ? "ticket" : "tickets"} found
          </p>
        </div>
        <Link href="/tickets/new" className={buttonVariants()}>
          New ticket
        </Link>
      </div>

      <TicketsFilters
        q={parsed.q}
        status={parsed.status ?? "all"}
        priority={parsed.priority ?? "all"}
        category={parsed.category ?? "all"}
        sort={parsed.sort}
      />

      {result.items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <p className="text-base font-medium">
              {hasAnyFilter
                ? "No tickets match your current filters."
                : "No tickets have been created yet."}
            </p>
            <p className="text-sm text-muted-foreground">
              {hasAnyFilter
                ? "Try clearing or adjusting your search and filter criteria."
                : "Submit a new support ticket to get started."}
            </p>
            <div className="pt-2">
              {hasAnyFilter ? (
                <Link
                  href="/tickets"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Reset filters
                </Link>
              ) : (
                <Link href="/tickets/new" className={buttonVariants({ size: "sm" })}>
                  Create your first ticket
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Mobile card list (360px+) */}
          <div className="space-y-3 md:hidden">
            {result.items.map((ticket) => (
              <Card key={ticket.id} size="sm">
                <CardContent className="space-y-2 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/tickets/${ticket.id}`}
                      className="font-mono text-xs font-semibold text-primary hover:underline"
                    >
                      {ticket.ticketNumber}
                    </Link>
                    <StatusBadge status={ticket.status} />
                  </div>
                  <Link
                    href={`/tickets/${ticket.id}`}
                    className="block font-medium text-sm hover:underline break-words"
                  >
                    {ticket.title}
                  </Link>
                  <div className="flex flex-wrap gap-1.5">
                    <PriorityBadge priority={ticket.priority} />
                    <SlaBadge ticket={ticket} now={now} />
                  </div>
                  <div className="text-xs text-muted-foreground space-y-0.5 pt-1">
                    <div>
                      {ticket.category} · Assignee:{" "}
                      {ticket.assigneeName ?? "Unassigned"}
                    </div>
                    <div>Due: {formatDateTimeMYT(ticket.dueAt)}</div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block rounded-xl border bg-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">SLA</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {result.items.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap">
                      <Link
                        href={`/tickets/${ticket.id}`}
                        className="text-primary hover:underline"
                      >
                        {ticket.ticketNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <Link
                        href={`/tickets/${ticket.id}`}
                        className="font-medium hover:underline line-clamp-2"
                      >
                        {ticket.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {ticket.category}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <PriorityBadge priority={ticket.priority} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <SlaBadge ticket={ticket} now={now} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {ticket.assigneeName ?? "Unassigned"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTimeMYT(ticket.dueAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {result.totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="flex items-center justify-between gap-4 pt-2"
            >
              <span className="text-xs sm:text-sm text-muted-foreground">
                Page {result.page} of {result.totalPages}
              </span>
              <div className="flex items-center gap-2">
                {result.page > 1 ? (
                  <Link
                    href={buildPageHref(currentUrlParams, result.page - 1)}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Previous
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                      className: "opacity-50 pointer-events-none",
                    })}
                  >
                    Previous
                  </span>
                )}
                {result.page < result.totalPages ? (
                  <Link
                    href={buildPageHref(currentUrlParams, result.page + 1)}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Next
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                      className: "opacity-50 pointer-events-none",
                    })}
                  >
                    Next
                  </span>
                )}
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
