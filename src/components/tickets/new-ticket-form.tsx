"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CATEGORIES } from "@/lib/constants";
import {
  createTicketAction,
  type CreateTicketActionState,
} from "@/server/actions/ticket-actions";

const initialState: CreateTicketActionState = {};

export function NewTicketForm() {
  const [state, formAction, pending] = useActionState(
    createTicketAction,
    initialState
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Submit an IT Support Ticket</CardTitle>
        <CardDescription>
          New tickets start at P3 Medium (24-hour SLA). A technician will triage
          and update priority if urgent.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="title">Title</Label>
              <span className="text-xs text-muted-foreground">
                {title.trim().length}/120 (min 5)
              </span>
            </div>
            <Input
              id="title"
              name="title"
              type="text"
              required
              minLength={5}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., VPN client fails to connect from branch office"
              disabled={pending}
              aria-invalid={Boolean(state.fieldErrors?.title)}
              aria-describedby={
                state.fieldErrors?.title ? "title-error" : undefined
              }
            />
            {state.fieldErrors?.title?.[0] && (
              <p id="title-error" className="text-xs text-destructive">
                {state.fieldErrors.title[0]}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <select
              id="category"
              name="category"
              required
              defaultValue=""
              disabled={pending}
              aria-invalid={Boolean(state.fieldErrors?.category)}
              aria-describedby={
                state.fieldErrors?.category ? "category-error" : undefined
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            >
              <option value="" disabled>
                Select a category...
              </option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {state.fieldErrors?.category?.[0] && (
              <p id="category-error" className="text-xs text-destructive">
                {state.fieldErrors.category[0]}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="description">Description</Label>
              <span className="text-xs text-muted-foreground">
                {description.trim().length}/5000 (min 10)
              </span>
            </div>
            <textarea
              id="description"
              name="description"
              required
              minLength={10}
              maxLength={5000}
              rows={6}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue, affected device or software, and any error message. Do not enter real personal information."
              disabled={pending}
              aria-invalid={Boolean(state.fieldErrors?.description)}
              aria-describedby={
                state.fieldErrors?.description ? "description-error" : undefined
              }
              className="w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            />
            {state.fieldErrors?.description?.[0] && (
              <p id="description-error" className="text-xs text-destructive">
                {state.fieldErrors.description[0]}
              </p>
            )}
          </div>

          {state.error && (
            <p
              role="alert"
              className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2"
            >
              {state.error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Link
              href="/tickets"
              className={buttonVariants({ variant: "outline" })}
            >
              Cancel
            </Link>
            <Button type="submit" disabled={pending}>
              {pending ? "Submitting..." : "Create ticket"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
