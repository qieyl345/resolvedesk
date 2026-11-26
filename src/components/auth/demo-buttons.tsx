"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { signIn } from "@/lib/auth-client";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/constants";

interface DemoButtonsProps {
  layout?: "row" | "col";
}

export function DemoButtons({ layout = "row" }: DemoButtonsProps) {
  const router = useRouter();
  const [loadingRole, setLoadingRole] = useState<
    "requester" | "technician" | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const requesterDemo = DEMO_ACCOUNTS.find((a) => a.role === "requester")!;
  const technicianDemo = DEMO_ACCOUNTS.find((a) => a.role === "technician")!;

  async function handleDemoLogin(role: "requester" | "technician") {
    setError(null);
    setLoadingRole(role);

    const account = role === "requester" ? requesterDemo : technicianDemo;
    try {
      const result = await signIn.email({
        email: account.email,
        password: DEMO_PASSWORD,
      });

      if (result.error) {
        setError(result.error.message || "Could not sign in to demo account.");
        setLoadingRole(null);
        return;
      }

      router.push(role === "technician" ? "/dashboard" : "/tickets");
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
      setLoadingRole(null);
    }
  }

  return (
    <div className="space-y-3">
      <div
        className={
          layout === "col"
            ? "flex flex-col gap-2"
            : "flex flex-col sm:flex-row gap-3"
        }
      >
        <Button
          type="button"
          variant="default"
          disabled={loadingRole !== null}
          onClick={() => handleDemoLogin("requester")}
          className="w-full sm:w-auto"
        >
          {loadingRole === "requester"
            ? "Signing in..."
            : "Try as requester"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={loadingRole !== null}
          onClick={() => handleDemoLogin("technician")}
          className="w-full sm:w-auto"
        >
          {loadingRole === "technician"
            ? "Signing in..."
            : "Try as technician"}
        </Button>
      </div>
      {error && (
        <p
          role="alert"
          className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2"
        >
          {error}
        </p>
      )}
    </div>
  );
}
