import Link from "next/link";
import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { authorize } from "@/lib/authorization";
import { DASHBOARD_RANGES, parseDashboardRange } from "@/lib/dashboard";
import { requireSession } from "@/lib/session";
import { getDashboardMetricsForUser } from "@/server/queries/dashboard-queries";

interface DashboardPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function formatMedianHours(hours: number | null): string {
  if (hours === null) {
    return "No data";
  }
  if (hours < 1) {
    return `${Math.round(hours * 60)} min`;
  }
  return `${hours.toFixed(1)} hrs`;
}

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  const user = await requireSession();
  const authResult = authorize({ user, action: "dashboard:view" });

  if (!authResult.allowed) {
    return (
      <Card className="max-w-lg mx-auto mt-8">
        <CardHeader>
          <CardTitle>403 — Technician Access Required</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>{authResult.reason}</p>
          <Link
            href="/tickets"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Return to your tickets
          </Link>
        </CardContent>
      </Card>
    );
  }

  const raw = await searchParams;
  const rangeParam = Array.isArray(raw.range) ? raw.range[0] : raw.range;
  const range = parseDashboardRange(rangeParam);
  const metrics = await getDashboardMetricsForUser(user, range);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">SLA Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Reporting window: last {range} days (Asia/Kuala_Lumpur)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Date range filter" className="flex items-center gap-1">
            {DASHBOARD_RANGES.map((days) => (
              <Link
                key={days}
                href={`/dashboard?range=${days}`}
                className={buttonVariants({
                  variant: range === days ? "default" : "outline",
                  size: "sm",
                })}
              >
                {days}d
              </Link>
            ))}
          </nav>

          <a
            href={`/api/export?range=${range}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Export CSV
          </a>
        </div>
      </div>

      <section
        aria-label="Key performance metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Created ({range}d)</CardDescription>
            <CardTitle className="text-3xl font-bold">
              {metrics.createdInRange}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Tickets with created_at inside the last {range} MYT calendar days.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Currently Unresolved</CardDescription>
            <CardTitle className="text-3xl font-bold">
              {metrics.currentlyUnresolved}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            All open or in-progress tickets right now (not limited by range).
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Currently Breached</CardDescription>
            <CardTitle className="text-3xl font-bold text-red-700">
              {metrics.currentlyBreached}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Unresolved tickets where current time is later than due_at (all-time).
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>SLA Compliance ({range}d)</CardDescription>
            <CardTitle className="text-3xl font-bold">
              {metrics.slaCompliancePct === null
                ? "No data"
                : `${metrics.slaCompliancePct}%`}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Share of tickets with resolved_at in range that met due_at (
            {metrics.resolvedInRangeCount} resolved).
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Median Resolution ({range}d)</CardDescription>
            <CardTitle className="text-3xl font-bold">
              {formatMedianHours(metrics.medianResolutionHours)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Median created_at to resolved_at duration for tickets resolved in
            range.
          </CardContent>
        </Card>
      </section>

      <DashboardCharts
        rangeDays={metrics.rangeDays}
        dailySeries={metrics.dailySeries}
        unresolvedByPriority={metrics.unresolvedByPriority}
        createdByCategory={metrics.createdByCategory}
      />

      <p className="text-xs text-muted-foreground">
        Note: Reopened tickets are counted by their current state (unresolved),
        and the daily resolved series uses each ticket&apos;s current{" "}
        <code>resolved_at</code> timestamp. All dates are stored in UTC and
        grouped/displayed in Asia/Kuala_Lumpur (UTC+8).
      </p>
    </div>
  );
}
