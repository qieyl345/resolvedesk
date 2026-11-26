"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  STATUS_LABELS,
} from "@/lib/constants";
import type { TicketSortOption } from "@/lib/validators";

interface TicketsFiltersProps {
  q?: string;
  status?: string;
  priority?: string;
  category?: string;
  sort: TicketSortOption;
}

const selectClassName =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function TicketsFilters({
  q = "",
  status = "all",
  priority = "all",
  category = "all",
  sort,
}: TicketsFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchText, setSearchText] = useState(q);

  function pushParams(updates: Record<string, string | undefined>) {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("page");
    for (const [key, value] of Object.entries(updates)) {
      if (!value || value === "all") {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    const qs = next.toString();
    router.push(qs ? `/tickets?${qs}` : "/tickets");
  }

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    pushParams({ q: searchText.trim() || undefined });
  }

  const hasFilters =
    Boolean(q) ||
    status !== "all" ||
    priority !== "all" ||
    category !== "all" ||
    sort !== "newest";

  return (
    <div className="rounded-xl border bg-card p-4 space-y-3">
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col sm:flex-row gap-2"
      >
        <div className="flex-1">
          <Label htmlFor="ticket-search" className="sr-only">
            Search by ticket number or title
          </Label>
          <Input
            id="ticket-search"
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search by RD-0001 or title..."
            className="h-9"
          />
        </div>
        <Button type="submit" variant="secondary" size="sm" className="h-9 px-4">
          Search
        </Button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="space-y-1">
          <Label htmlFor="filter-status" className="text-xs text-muted-foreground">
            Status
          </Label>
          <select
            id="filter-status"
            value={status}
            onChange={(e) => pushParams({ status: e.target.value })}
            className={selectClassName}
          >
            <option value="all">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="filter-priority" className="text-xs text-muted-foreground">
            Priority
          </Label>
          <select
            id="filter-priority"
            value={priority}
            onChange={(e) => pushParams({ priority: e.target.value })}
            className={selectClassName}
          >
            <option value="all">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="filter-category" className="text-xs text-muted-foreground">
            Category
          </Label>
          <select
            id="filter-category"
            value={category}
            onChange={(e) => pushParams({ category: e.target.value })}
            className={selectClassName}
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="filter-sort" className="text-xs text-muted-foreground">
            Sort by
          </Label>
          <select
            id="filter-sort"
            value={sort}
            onChange={(e) => pushParams({ sort: e.target.value })}
            className={selectClassName}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="due_soon">Due soonest</option>
            <option value="priority">Highest priority</option>
          </select>
        </div>
      </div>

      {hasFilters && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchText("");
              router.push("/tickets");
            }}
          >
            Clear all filters
          </Button>
        </div>
      )}
    </div>
  );
}
