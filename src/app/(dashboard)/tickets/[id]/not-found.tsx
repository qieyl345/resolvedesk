import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function TicketNotFound() {
  return (
    <Card className="max-w-lg mx-auto mt-8">
      <CardHeader>
        <CardTitle>Ticket not found</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        <p>
          The requested ticket does not exist or you do not have permission to
          view it.
        </p>
        <Link
          href="/tickets"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Back to tickets
        </Link>
      </CardContent>
    </Card>
  );
}
