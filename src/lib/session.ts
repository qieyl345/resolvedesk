import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import type { Role, SessionUser } from "@/types";

export async function getServerSession(): Promise<SessionUser | null> {
  const result = await auth.api.getSession({
    headers: await headers(),
  });

  if (!result?.user) {
    return null;
  }

  const rawUser = result.user as {
    id: string;
    name: string;
    email: string;
    role?: string;
    isDemoAccount?: boolean;
  };

  const role: Role =
    rawUser.role === "technician" ? "technician" : "requester";

  return {
    id: rawUser.id,
    name: rawUser.name,
    email: rawUser.email,
    role,
    isDemoAccount: Boolean(rawUser.isDemoAccount),
  };
}

export async function requireSession(): Promise<SessionUser> {
  const user = await getServerSession();
  if (!user) {
    redirect("/sign-in");
  }
  return user;
}
