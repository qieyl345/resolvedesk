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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      <AppHeader user={user} />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-6xl mx-auto w-full px-4 py-6 outline-none"
      >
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
