import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { authorize } from "@/lib/authorization";
import { requireSession } from "@/lib/session";

export default async function DashboardPage() {
  const user = await requireSession();
  const authResult = authorize({ user, action: "dashboard:view" });

  if (!authResult.allowed) {
    return (
      <Card className="max-w-lg mx-auto mt-8">
        <CardHeader>
          <CardTitle>403 — Technician Access Required</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>{authResult.reason}</p>
          <Link
            href="/tickets"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Return to your tickets
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">SLA Dashboard</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Technician View — {user.name}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          SLA metrics, charts, and CSV export will be added in Milestone M4.
        </CardContent>
      </Card>
    </div>
  );
}
