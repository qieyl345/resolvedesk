"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/types";

interface AppHeaderProps {
  user: SessionUser;
}

export function AppHeader({ user }: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    router.push("/sign-in");
    router.refresh();
  }

  const navItems = [
    { href: "/tickets", label: "Tickets" },
    { href: "/tickets/new", label: "New Ticket" },
    ...(user.role === "technician"
      ? [{ href: "/dashboard", label: "Dashboard" }]
      : []),
  ];

  return (
    <header className="border-b bg-background">
      <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 flex-wrap">
          <Link href="/" className="font-bold text-lg tracking-tight">
            ResolveDesk
          </Link>
          <nav aria-label="Workspace" className="flex items-center gap-1 sm:gap-2">
            {navItems.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href === "/tickets" &&
                  pathname.startsWith("/tickets/") &&
                  pathname !== "/tickets/new");

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium truncate max-w-[140px] sm:max-w-none">
              {user.name}
            </span>
            <Badge variant={user.role === "technician" ? "default" : "secondary"}>
              {user.role}
            </Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </Button>
        </div>
      </div>
    </header>
  );
}
