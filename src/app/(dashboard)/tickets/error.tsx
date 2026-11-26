"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function TicketsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="max-w-lg mx-auto mt-8">
      <CardHeader>
        <CardTitle>Something went wrong loading tickets</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        <p>
          An unexpected error occurred while fetching ticket data. Please try
          again.
        </p>
        <div className="flex gap-2">
          <Button type="button" size="sm" onClick={() => reset()}>
            Try again
          </Button>
          <Link
            href="/tickets"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Reload list
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
