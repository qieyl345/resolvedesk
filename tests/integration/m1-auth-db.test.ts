import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { DEMO_ACCOUNTS } from "@/lib/constants";
import { assertDemoDatabaseEnv, seedDemoAccounts } from "../../scripts/seed";
import { resetDemoDatabase } from "../../scripts/reset";
import { ensureTestDatabaseReady, teardownTestDatabase } from "./setup";

describe("M1 auth schema, seed, and transaction integration", () => {
  beforeAll(async () => {
    process.env.DEMO_DATABASE = "true";
    await ensureTestDatabaseReady();
  }, 30_000);

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it("refuses seed/reset unless DEMO_DATABASE=true", () => {
    const prev = process.env.DEMO_DATABASE;
    try {
      process.env.DEMO_DATABASE = "false";
      expect(() => assertDemoDatabaseEnv()).toThrow(/DEMO_DATABASE/);
      delete process.env.DEMO_DATABASE;
      expect(() => assertDemoDatabaseEnv()).toThrow(/DEMO_DATABASE/);
    } finally {
      process.env.DEMO_DATABASE = prev;
    }
  });

  it(
    "seeds and resets demo accounts idempotently",
    async () => {
      await resetDemoDatabase({ withTickets: false });
      await seedDemoAccounts();

      const users = await db.select().from(schema.user);
      expect(users).toHaveLength(DEMO_ACCOUNTS.length);

      for (const demo of DEMO_ACCOUNTS) {
        const found = users.find((u) => u.email === demo.email);
        expect(found).toBeDefined();
        expect(found?.role).toBe(demo.role);
        expect(found?.isDemoAccount).toBe(true);
      }
    },
    30_000
  );

  it(
    "rolls back all writes inside a failed db.transaction",
    async () => {
      const reqUser = DEMO_ACCOUNTS[0];
      const beforeTickets = await db.select().from(schema.tickets);

      await expect(
        db.transaction(async (tx) => {
          await tx.insert(schema.tickets).values({
            title: "Rollback test ticket",
            description:
              "Testing that transaction rollback prevents partial writes.",
            category: "Software",
            priority: "P3",
            status: "open",
            requesterId: reqUser.id,
            dueAt: new Date(Date.now() + 86_400_000),
          });
          throw new Error("Simulated failure after insert");
        })
      ).rejects.toThrow("Simulated failure after insert");

      const afterTickets = await db
        .select()
        .from(schema.tickets)
        .where(eq(schema.tickets.title, "Rollback test ticket"));

      expect(afterTickets).toHaveLength(0);
      expect((await db.select().from(schema.tickets)).length).toBe(
        beforeTickets.length
      );
    },
    30_000
  );
});
