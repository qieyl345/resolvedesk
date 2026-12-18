"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  CategoryCountPoint,
  DailySeriesPoint,
  DashboardRange,
  PriorityCountPoint,
} from "@/lib/dashboard";

interface DashboardChartsProps {
  rangeDays: DashboardRange;
  dailySeries: DailySeriesPoint[];
  unresolvedByPriority: PriorityCountPoint[];
  createdByCategory: CategoryCountPoint[];
}

export function DashboardCharts({
  rangeDays,
  dailySeries,
  unresolvedByPriority,
  createdByCategory,
}: DashboardChartsProps) {
  const hasDailyActivity = dailySeries.some(
    (d) => d.created > 0 || d.resolved > 0
  );
  const hasUnresolved = unresolvedByPriority.some((p) => p.count > 0);
  const hasCategory = createdByCategory.some((c) => c.count > 0);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Daily Created vs. Resolved ({rangeDays} days)
          </CardTitle>
          <CardDescription>
            Grouped by calendar day in Asia/Kuala_Lumpur (UTC+8). Resolved
            counts use each ticket&apos;s current resolved_at timestamp.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!hasDailyActivity ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No data for the selected {rangeDays}-day window.
            </p>
          ) : (
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={dailySeries}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11 }}
                    interval={rangeDays === 90 ? 8 : rangeDays === 30 ? 3 : 0}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="created"
                    name="Created"
                    fill="#2563eb"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="resolved"
                    name="Resolved"
                    fill="#0d9488"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Currently Unresolved by Priority
            </CardTitle>
            <CardDescription>
              All open and in-progress tickets regardless of date range.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!hasUnresolved ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No data — all tickets are currently resolved or closed.
              </p>
            ) : (
              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={unresolvedByPriority}
                    margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar
                      dataKey="count"
                      name="Unresolved"
                      fill="#ea580c"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Tickets Created by Category ({rangeDays} days)
            </CardTitle>
            <CardDescription>
              Breakdown of tickets created during the selected period.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!hasCategory ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No data for the selected {rangeDays}-day window.
              </p>
            ) : (
              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={createdByCategory}
                    margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar
                      dataKey="count"
                      name="Created"
                      fill="#4f46e5"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
