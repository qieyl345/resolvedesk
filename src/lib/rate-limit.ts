import { sql } from "drizzle-orm";
import crypto from "node:crypto";
import { db } from "@/db";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Serverless-safe PostgreSQL rate limiter backed by the `rate_limit` table.
 * Uses an atomic INSERT ... ON CONFLICT DO UPDATE so concurrent serverless
 * invocations cannot bypass the window counter.
 */
export async function checkRateLimit(options: {
  key: string;
  max: number;
  windowMs: number;
  nowMs?: number;
}): Promise<RateLimitResult> {
  const { key, max, windowMs } = options;
  const nowMs = options.nowMs ?? Date.now();
  const windowStartMs = nowMs - windowMs;
  const id = crypto.randomUUID();

  const result = await db.execute<{ count: number; last_request: string | number }>(
    sql`
      INSERT INTO "rate_limit" ("id", "key", "count", "last_request")
      VALUES (${id}, ${key}, 1, ${nowMs})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "rate_limit"."last_request" <= ${windowStartMs} THEN 1
          ELSE "rate_limit"."count" + 1
        END,
        "last_request" = CASE
          WHEN "rate_limit"."last_request" <= ${windowStartMs} THEN ${nowMs}
          ELSE "rate_limit"."last_request"
        END
      RETURNING "count", "last_request"
    `
  );

  const row = result.rows[0];
  const count = Number(row?.count ?? 1);
  const lastRequest = Number(row?.last_request ?? nowMs);

  if (count > max) {
    const resetAtMs = lastRequest + windowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((resetAtMs - nowMs) / 1000)
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  return {
    allowed: true,
    remaining: Math.max(0, max - count),
    retryAfterSeconds: 0,
  };
}
