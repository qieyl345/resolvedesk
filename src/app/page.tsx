import Link from "next/link";
import { DemoButtons } from "@/components/auth/demo-buttons";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getServerSession } from "@/lib/session";

export default async function HomePage() {
  const user = await getServerSession();

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-lg tracking-tight">
              ResolveDesk
            </span>
            <Badge variant="secondary">Demo</Badge>
          </div>
          <nav aria-label="Primary">
            {user ? (
              <Link
                href={user.role === "technician" ? "/dashboard" : "/tickets"}
                className={buttonVariants({ size: "sm" })}
              >
                Open workspace
              </Link>
            ) : (
              <Link
                href="/sign-in"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-12 space-y-10">
        <section className="space-y-4 max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            IT helpdesk ticketing with transparent SLA tracking
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground">
            Staff submit hardware, software, network, printer, and account
            requests. Technicians triage, collaborate with internal notes, and
            track 24/7 resolution targets on a live SLA dashboard.
          </p>

          {user ? (
            <div className="pt-2">
              <Link
                href={user.role === "technician" ? "/dashboard" : "/tickets"}
                className={buttonVariants()}
              >
                Continue as {user.name} ({user.role})
              </Link>
            </div>
          ) : (
            <div className="pt-2 space-y-3">
              <p className="text-sm font-medium">
                Explore immediately with a synthetic demo account:
              </p>
              <DemoButtons />
            </div>
          )}
        </section>

        <section
          aria-label="Key capabilities"
          className="grid gap-4 sm:grid-cols-3"
        >
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Role-scoped access</CardTitle>
              <CardDescription>
                Requesters only see their own tickets and public updates.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Technicians manage assignments, priority changes, internal notes,
              and analytics.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Deterministic SLAs</CardTitle>
              <CardDescription>
                Clear 24/7 targets from P1 Critical (4h) to P4 Low (72h).
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Every state transition and priority update is recorded in an
              append-only audit timeline.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">SLA reporting</CardTitle>
              <CardDescription>
                7, 30, and 90-day resolution compliance and median time.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Built for Asia/Kuala_Lumpur reporting with formula-safe CSV
              export.
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t bg-muted/30">
        <div className="max-w-5xl mx-auto px-4 py-4 text-xs text-muted-foreground">
          Demo notice: All organisations, people, devices, and tickets are
          synthetic. Do not enter real personal or confidential information.
        </div>
      </footer>
    </div>
  );
}
