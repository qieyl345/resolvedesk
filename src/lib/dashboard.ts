import {
  CATEGORIES,
  DISPLAY_TIMEZONE,
  PRIORITIES,
} from "@/lib/constants";
import { isBreached, isUnresolved, metSla } from "@/lib/sla";
import type { TicketCategory, TicketPriority, TicketStatus } from "@/types";

export const DASHBOARD_RANGES = [7, 30, 90] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

export interface DashboardTicketRow {
  id: number;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: Date;
  dueAt: Date;
  resolvedAt: Date | null;
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  created: number;
  resolved: number;
}

export interface PriorityCountPoint {
  priority: TicketPriority;
  count: number;
}

export interface CategoryCountPoint {
  category: TicketCategory;
  count: number;
}

export interface DashboardMetrics {
  rangeDays: DashboardRange;
  createdInRange: number;
  currentlyUnresolved: number;
  currentlyBreached: number;
  resolvedInRangeCount: number;
  slaCompliancePct: number | null;
  medianResolutionHours: number | null;
  dailySeries: DailySeriesPoint[];
  unresolvedByPriority: PriorityCountPoint[];
  createdByCategory: CategoryCountPoint[];
}

const klDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: DISPLAY_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const klShortLabelFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: DISPLAY_TIMEZONE,
  day: "2-digit",
  month: "short",
});

const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function parseDashboardRange(raw: string | undefined): DashboardRange {
  if (raw === "7") return 7;
  if (raw === "90") return 90;
  return 30;
}

/**
 * Formats a UTC Date into its YYYY-MM-DD calendar date in Asia/Kuala_Lumpur (UTC+8).
 */
export function toKualaLumpurDateKey(date: Date): string {
  return klDateFormatter.format(date);
}

/**
 * Returns UTC bounds [startUtc, endUtc] covering `rangeDays` calendar days
 * in Asia/Kuala_Lumpur ending on `now`, plus ordered YYYY-MM-DD day keys.
 */
export function getDashboardRangeBounds(
  rangeDays: DashboardRange,
  now: Date
): { startUtc: Date; endUtc: Date; dayKeys: string[] } {
  const todayKey = toKualaLumpurDateKey(now);
  const [year, month, day] = todayKey.split("-").map(Number);
  const todayMidnightUtcMs = Date.UTC(year, month - 1, day) - MYT_OFFSET_MS;
  const startUtcMs = todayMidnightUtcMs - (rangeDays - 1) * DAY_MS;

  const dayKeys: string[] = [];
  for (let i = 0; i < rangeDays; i++) {
    const dayDate = new Date(startUtcMs + i * DAY_MS + 12 * 3600_000);
    dayKeys.push(toKualaLumpurDateKey(dayDate));
  }

  return {
    startUtc: new Date(startUtcMs),
    endUtc: now,
    dayKeys,
  };
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function computeDashboardMetrics(
  tickets: DashboardTicketRow[],
  rangeDays: DashboardRange,
  now: Date
): DashboardMetrics {
  const { startUtc, endUtc, dayKeys } = getDashboardRangeBounds(rangeDays, now);
  const startMs = startUtc.getTime();
  const endMs = endUtc.getTime();

  const dailyMap = new Map<string, { created: number; resolved: number }>();
  for (const key of dayKeys) {
    dailyMap.set(key, { created: 0, resolved: 0 });
  }

  const priorityCounts = new Map<TicketPriority, number>();
  for (const p of PRIORITIES) {
    priorityCounts.set(p, 0);
  }

  const categoryCounts = new Map<TicketCategory, number>();
  for (const c of CATEGORIES) {
    categoryCounts.set(c, 0);
  }

  let createdInRange = 0;
  let currentlyUnresolved = 0;
  let currentlyBreached = 0;
  let resolvedInRangeCount = 0;
  let resolvedMetCount = 0;
  const resolutionHours: number[] = [];

  for (const ticket of tickets) {
    const createdMs = ticket.createdAt.getTime();

    if (createdMs >= startMs && createdMs <= endMs) {
      createdInRange += 1;
      categoryCounts.set(
        ticket.category,
        (categoryCounts.get(ticket.category) ?? 0) + 1
      );
      const createdDay = toKualaLumpurDateKey(ticket.createdAt);
      const bucket = dailyMap.get(createdDay);
      if (bucket) {
        bucket.created += 1;
      }
    }

    if (isUnresolved(ticket.status)) {
      currentlyUnresolved += 1;
      priorityCounts.set(
        ticket.priority,
        (priorityCounts.get(ticket.priority) ?? 0) + 1
      );
      if (isBreached({ status: ticket.status, dueAt: ticket.dueAt }, now)) {
        currentlyBreached += 1;
      }
    }

    if (ticket.resolvedAt !== null && !isUnresolved(ticket.status)) {
      const resolvedMs = ticket.resolvedAt.getTime();
      if (resolvedMs >= startMs && resolvedMs <= endMs) {
        resolvedInRangeCount += 1;
        const met = metSla({
          status: ticket.status,
          dueAt: ticket.dueAt,
          resolvedAt: ticket.resolvedAt,
        });
        if (met) {
          resolvedMetCount += 1;
        }
        resolutionHours.push(Math.max(0, (resolvedMs - createdMs) / 3_600_000));

        const resolvedDay = toKualaLumpurDateKey(ticket.resolvedAt);
        const bucket = dailyMap.get(resolvedDay);
        if (bucket) {
          bucket.resolved += 1;
        }
      }
    }
  }

  const slaCompliancePct =
    resolvedInRangeCount === 0
      ? null
      : Math.round((resolvedMetCount / resolvedInRangeCount) * 1000) / 10;

  const rawMedian = computeMedian(resolutionHours);
  const medianResolutionHours =
    rawMedian === null ? null : Math.round(rawMedian * 10) / 10;

  const dailySeries: DailySeriesPoint[] = dayKeys.map((date) => {
    const [y, m, d] = date.split("-").map(Number);
    const noonUtc = new Date(Date.UTC(y, m - 1, d, 4, 0, 0));
    const counts = dailyMap.get(date) ?? { created: 0, resolved: 0 };
    return {
      date,
      label: klShortLabelFormatter.format(noonUtc),
      created: counts.created,
      resolved: counts.resolved,
    };
  });

  const unresolvedByPriority: PriorityCountPoint[] = PRIORITIES.map((p) => ({
    priority: p,
    count: priorityCounts.get(p) ?? 0,
  }));

  const createdByCategory: CategoryCountPoint[] = CATEGORIES.map((c) => ({
    category: c,
    count: categoryCounts.get(c) ?? 0,
  }));

  return {
    rangeDays,
    createdInRange,
    currentlyUnresolved,
    currentlyBreached,
    resolvedInRangeCount,
    slaCompliancePct,
    medianResolutionHours,
    dailySeries,
    unresolvedByPriority,
    createdByCategory,
  };
}
