import { AppHeader } from "@/components/layout/app-header";
import { requireSession } from "@/lib/session";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireSession();

  return (
    <div className="min-h-screen flex flex-col bg-muted/20">
      <AppHeader user={user} />
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-6">
        {children}
      </main>
      <footer className="border-t bg-background">
        <div className="max-w-6xl mx-auto px-4 py-3 text-xs text-muted-foreground">
          Demo environment — all data is synthetic. Do not enter real personal
          information.
        </div>
      </footer>
    </div>
  );
}
