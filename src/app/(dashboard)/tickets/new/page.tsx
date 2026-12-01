import Link from "next/link";
import { NewTicketForm } from "@/components/tickets/new-ticket-form";
import { requireSession } from "@/lib/session";

export default async function NewTicketPage() {
  await requireSession();

  return (
    <div className="space-y-4">
      <div>
        <Link
          href="/tickets"
          className="text-sm text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
        >
          ← Back to tickets
        </Link>
      </div>
      <NewTicketForm />
    </div>
  );
}
