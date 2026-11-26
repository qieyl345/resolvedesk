import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { sql } from "drizzle-orm";
import { db, closeDb } from "@/db";
import { assertDemoDatabaseEnv, seedDemoAccounts } from "./seed";

export async function resetDemoDatabase(): Promise<void> {
  assertDemoDatabaseEnv();

  await db.transaction(async (tx) => {
    await tx.execute(
      sql`TRUNCATE TABLE "ticket_events", "comments", "tickets", "session", "rate_limit", "verification", "account", "user" RESTART IDENTITY CASCADE`
    );
    await tx.execute(sql`ALTER SEQUENCE resolvedesk_ticket_seq RESTART WITH 1`);
  });

  await seedDemoAccounts();
}

async function main() {
  await resetDemoDatabase();
  console.log("Demo database reset complete.");
}

if (require.main === module) {
  main()
    .then(() => closeDb())
    .catch(async (err) => {
      console.error("Reset failed:", err);
      await closeDb();
      process.exit(1);
    });
}
