import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";

const DEMO_LOCKED_PATHS = new Set([
  "/change-password",
  "/set-password",
  "/change-email",
  "/delete-user",
  "/reset-password",
  "/request-password-reset",
]);

function getBaseUrl(): string {
  if (process.env.BETTER_AUTH_URL) {
    return process.env.BETTER_AUTH_URL;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3000";
}

export const auth = betterAuth({
  baseURL: getBaseUrl(),
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  user: {
    changeEmail: {
      enabled: false,
    },
    deleteUser: {
      enabled: false,
    },
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "requester",
        input: false,
        returned: true,
      },
      isDemoAccount: {
        type: "boolean",
        required: true,
        defaultValue: false,
        input: false,
        returned: true,
      },
    },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": {
        window: 60,
        max: 20,
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (!DEMO_LOCKED_PATHS.has(ctx.path)) {
        return;
      }

      // Check active session user for demo account lock
      const sessionData = await getSessionFromCtx(ctx);
      if (sessionData?.user) {
        const isDemo = (sessionData.user as { isDemoAccount?: boolean })
          .isDemoAccount;
        if (isDemo) {
          throw new APIError("FORBIDDEN", {
            message:
              "Password, email, and account changes are disabled for demo accounts.",
          });
        }
      }

      // Also block unauthenticated password reset requests targeting a demo email
      if (
        ctx.path === "/request-password-reset" &&
        ctx.body &&
        typeof (ctx.body as { email?: unknown }).email === "string"
      ) {
        const email = (ctx.body as { email: string }).email.toLowerCase();
        const [targetUser] = await db
          .select({ isDemoAccount: schema.user.isDemoAccount })
          .from(schema.user)
          .where(eq(schema.user.email, email))
          .limit(1);

        if (targetUser?.isDemoAccount) {
          throw new APIError("FORBIDDEN", {
            message:
              "Password, email, and account changes are disabled for demo accounts.",
          });
        }
      }
    }),
  },
  plugins: [nextCookies()],
});
