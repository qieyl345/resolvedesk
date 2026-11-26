import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { migrate as migrateNeon } from "drizzle-orm/neon-serverless/migrator";
import { getDb, closeDb } from "@/db";

export async function ensureTestDatabaseReady(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL must be set to a disposable PostgreSQL database to run integration tests."
    );
  }

  const db = getDb();
  const isNeon = new URL(url).hostname.endsWith(".neon.tech");
  if (isNeon) {
    await (migrateNeon as unknown as typeof migrate)(db, {
      migrationsFolder: "./drizzle",
    });
  } else {
    await migrate(db, { migrationsFolder: "./drizzle" });
  }
}

export async function teardownTestDatabase(): Promise<void> {
  await closeDb();
}
