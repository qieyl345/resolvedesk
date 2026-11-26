import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { eq } from "drizzle-orm";
import { db, closeDb } from "@/db";
import * as schema from "@/db/schema";
import { auth } from "@/lib/auth";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/constants";

export function assertDemoDatabaseEnv(): void {
  if (process.env.DEMO_DATABASE !== "true") {
    throw new Error(
      'Refusing to run seed/reset: DEMO_DATABASE must be explicitly set to "true".'
    );
  }
}

export async function seedDemoAccounts(): Promise<void> {
  assertDemoDatabaseEnv();

  const ctx = await auth.$context;
  const hashedPassword = await ctx.password.hash(DEMO_PASSWORD);
  const now = new Date();

  for (const demoUser of DEMO_ACCOUNTS) {
    const existing = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, demoUser.email))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(schema.user)
        .set({
          name: demoUser.name,
          role: demoUser.role,
          isDemoAccount: true,
          emailVerified: true,
          updatedAt: now,
        })
        .where(eq(schema.user.id, existing[0].id));
      continue;
    }

    await db.transaction(async (tx) => {
      await tx.insert(schema.user).values({
        id: demoUser.id,
        name: demoUser.name,
        email: demoUser.email,
        emailVerified: true,
        role: demoUser.role,
        isDemoAccount: true,
        createdAt: now,
        updatedAt: now,
      });

      await tx.insert(schema.account).values({
        id: `acc-${demoUser.id}`,
        accountId: demoUser.id,
        providerId: "credential",
        userId: demoUser.id,
        password: hashedPassword,
        createdAt: now,
        updatedAt: now,
      });
    });
  }
}

async function main() {
  await seedDemoAccounts();
  console.log(`Seeded ${DEMO_ACCOUNTS.length} demo accounts.`);
}

if (require.main === module) {
  main()
    .then(() => closeDb())
    .catch(async (err) => {
      console.error("Seed failed:", err);
      await closeDb();
      process.exit(1);
    });
}
