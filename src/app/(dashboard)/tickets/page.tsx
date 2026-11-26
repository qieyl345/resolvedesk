import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { authorize } from "@/lib/authorization";
import { requireSession } from "@/lib/session";

export default async function TicketsPage() {
  const user = await requireSession();
  const authResult = authorize({ user, action: "ticket:list" });

  if (!authResult.allowed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Access Denied</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {authResult.reason}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Tickets</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Signed in as {user.name} ({user.role})
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Ticket creation, list filtering, and detail views will be added in
          Milestone M2.
        </CardContent>
      </Card>
    </div>
  );
}
