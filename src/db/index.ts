import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as PgPool } from "pg";
import ws from "ws";
import * as schema from "./schema";

function isNeonUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname.endsWith(".neon.tech");
  } catch {
    return false;
  }
}

type DbInstance = ReturnType<typeof drizzlePg<typeof schema>>;

function createDb(): { db: DbInstance; close: () => Promise<void> } {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required.");
  }

  if (isNeonUrl(connectionString)) {
    // Configure WebSocket constructor for Node.js serverless/CLI environments
    // so NeonPool supports interactive ACID db.transaction() calls.
    neonConfig.webSocketConstructor = ws;
    const pool = new NeonPool({ connectionString });
    const db = drizzleNeon(pool, { schema }) as unknown as DbInstance;
    return { db, close: () => pool.end() };
  }

  const pool = new PgPool({ connectionString });
  const db = drizzlePg(pool, { schema });
  return { db, close: () => pool.end() };
}

let cached: { db: DbInstance; close: () => Promise<void> } | undefined;

export function getDb(): DbInstance {
  if (!cached) {
    cached = createDb();
  }
  return cached.db;
}

export async function closeDb(): Promise<void> {
  if (cached) {
    await cached.close();
    cached = undefined;
  }
}

export const db = new Proxy({} as DbInstance, {
  get(_target, prop, receiver) {
    return Reflect.get(getDb(), prop, receiver);
  },
});
