import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { sql } from "drizzle-orm";
import { db, closeDb } from "@/db";
import {
  assertDemoDatabaseEnv,
  seedDemoAccounts,
  seedDemoTickets,
} from "./seed";

export interface ResetOptions {
  withTickets?: boolean;
  referenceNow?: Date;
}

export async function resetDemoDatabase(
  options: ResetOptions = {}
): Promise<void> {
  assertDemoDatabaseEnv();

  const { withTickets = true, referenceNow = new Date() } = options;

  await db.transaction(async (tx) => {
    await tx.execute(
      sql`TRUNCATE TABLE "ticket_events", "comments", "tickets", "session", "rate_limit", "verification", "account", "user" RESTART IDENTITY CASCADE`
    );
    await tx.execute(sql`ALTER SEQUENCE resolvedesk_ticket_seq RESTART WITH 1`);
  });

  await seedDemoAccounts();
  if (withTickets) {
    await seedDemoTickets(referenceNow);
  }
}

async function main() {
  await resetDemoDatabase({ withTickets: true });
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
