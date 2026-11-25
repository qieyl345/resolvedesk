import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSession } from "@/lib/session";

export default async function NewTicketPage() {
  await requireSession();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">New Ticket</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Coming in Milestone M2</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>Ticket submission form will be built in Milestone M2.</p>
          <Link
            href="/tickets"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Back to tickets
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
