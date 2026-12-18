"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="max-w-lg mx-auto mt-8">
      <CardHeader>
        <CardTitle>Unable to load SLA dashboard</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        <p>
          An error occurred while computing dashboard metrics. Please try again.
        </p>
        <div className="flex gap-2">
          <Button type="button" size="sm" onClick={() => reset()}>
            Retry
          </Button>
          <Link
            href="/tickets"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Go to tickets
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
