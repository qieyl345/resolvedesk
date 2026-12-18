import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { count, eq } from "drizzle-orm";
import { db, closeDb } from "@/db";
import * as schema from "@/db/schema";
import { auth } from "@/lib/auth";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/constants";
import { generateDemoTickets } from "./seed-data";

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

export async function seedDemoTickets(
  referenceNow: Date = new Date()
): Promise<number> {
  assertDemoDatabaseEnv();

  const [{ total }] = await db.select({ total: count() }).from(schema.tickets);
  if (Number(total) > 0) {
    return 0;
  }

  const generated = generateDemoTickets(referenceNow, 20261126, 200);

  await db.transaction(async (tx) => {
    const insertedTickets = await tx
      .insert(schema.tickets)
      .values(
        generated.map((t) => ({
          title: t.title,
          description: t.description,
          category: t.category,
          priority: t.priority,
          status: t.status,
          requesterId: t.requesterId,
          assigneeId: t.assigneeId,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          dueAt: t.dueAt,
          resolvedAt: t.resolvedAt,
          closedAt: t.closedAt,
        }))
      )
      .returning({ id: schema.tickets.id });

    const commentRows: Array<typeof schema.comments.$inferInsert> = [];
    const eventRows: Array<typeof schema.ticketEvents.$inferInsert> = [];

    for (let i = 0; i < generated.length; i++) {
      const ticketId = insertedTickets[i].id;
      const item = generated[i];

      for (const c of item.comments) {
        commentRows.push({
          ticketId,
          authorId: c.authorId,
          body: c.body,
          isInternal: c.isInternal,
          createdAt: c.createdAt,
        });
      }

      for (const e of item.events) {
        eventRows.push({
          ticketId,
          actorId: e.actorId,
          eventType: e.eventType,
          oldValue: e.oldValue,
          newValue: e.newValue,
          reason: e.reason,
          createdAt: e.createdAt,
        });
      }
    }

    if (commentRows.length > 0) {
      await tx.insert(schema.comments).values(commentRows);
    }
    if (eventRows.length > 0) {
      await tx.insert(schema.ticketEvents).values(eventRows);
    }
  });

  return generated.length;
}

async function main() {
  await seedDemoAccounts();
  const insertedCount = await seedDemoTickets();
  console.log(
    `Seeded ${DEMO_ACCOUNTS.length} demo accounts and ${insertedCount} synthetic tickets.`
  );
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
