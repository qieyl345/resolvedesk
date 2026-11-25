import "dotenv/config";
import { sql } from "drizzle-orm";
import { db, closeDb } from "@/db";
import * as schema from "@/db/schema";
import { assertDemoDatabaseEnv, seedDemoAccounts } from "./seed";

export async function resetDemoDatabase(): Promise<void> {
  assertDemoDatabaseEnv();

  await db.transaction(async (tx) => {
    await tx.delete(schema.ticketEvents);
    await tx.delete(schema.comments);
    await tx.delete(schema.tickets);
    await tx.delete(schema.session);
    await tx.delete(schema.rateLimit);
    await tx.delete(schema.verification);
    await tx.delete(schema.account);
    await tx.delete(schema.user);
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
