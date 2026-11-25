import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/sign-in-form";
import { getServerSession } from "@/lib/session";

export default async function SignInPage() {
  const user = await getServerSession();
  if (user) {
    redirect(user.role === "technician" ? "/dashboard" : "/tickets");
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 bg-muted/30">
      <div className="mb-6">
        <Link
          href="/"
          className="text-sm font-medium text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
        >
          ← Back to ResolveDesk
        </Link>
      </div>
      <SignInForm />
    </main>
  );
}
