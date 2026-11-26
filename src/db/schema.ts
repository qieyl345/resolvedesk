import { sql } from "drizzle-orm";
import {
  pgTable,
  pgSequence,
  text,
  boolean,
  timestamp,
  serial,
  integer,
  bigint,
  index,
  check,
} from "drizzle-orm/pg-core";
import {
  CATEGORIES,
  EVENT_TYPES,
  PRIORITIES,
  ROLES,
  STATUSES,
} from "@/lib/constants";

// =============================================================================
// Better Auth Core Tables + Custom Fields
// =============================================================================

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: text("role", { enum: ROLES }).notNull().default("requester"),
    isDemoAccount: boolean("is_demo_account").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("user_role_check", sql`${table.role} IN ('requester', 'technician')`),
  ]
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)]
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)]
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// =============================================================================
// ResolveDesk Domain Tables
// =============================================================================

export const ticketNumberSeq = pgSequence("resolvedesk_ticket_seq", {
  startWith: 1,
  increment: 1,
});

export const tickets = pgTable(
  "tickets",
  {
    id: serial("id").primaryKey(),
    ticketNumber: text("ticket_number")
      .notNull()
      .unique()
      .default(
        sql`'RD-' || lpad(nextval('resolvedesk_ticket_seq')::text, 4, '0')`
      ),
    title: text("title").notNull(),
    description: text("description").notNull(),
    category: text("category", { enum: CATEGORIES }).notNull(),
    priority: text("priority", { enum: PRIORITIES }).notNull().default("P3"),
    status: text("status", { enum: STATUSES }).notNull().default("open"),
    requesterId: text("requester_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    assigneeId: text("assignee_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
  },
  (table) => [
    index("tickets_requester_id_idx").on(table.requesterId),
    index("tickets_assignee_id_idx").on(table.assigneeId),
    index("tickets_status_idx").on(table.status),
    index("tickets_priority_idx").on(table.priority),
    index("tickets_category_idx").on(table.category),
    index("tickets_created_at_idx").on(table.createdAt),
    index("tickets_resolved_at_idx").on(table.resolvedAt),
    check(
      "tickets_title_len_check",
      sql`char_length(${table.title}) >= 5 AND char_length(${table.title}) <= 120`
    ),
    check(
      "tickets_desc_len_check",
      sql`char_length(${table.description}) >= 10 AND char_length(${table.description}) <= 5000`
    ),
    check(
      "tickets_category_check",
      sql`${table.category} IN ('Hardware', 'Software', 'Network', 'Printer', 'Account')`
    ),
    check(
      "tickets_priority_check",
      sql`${table.priority} IN ('P1', 'P2', 'P3', 'P4')`
    ),
    check(
      "tickets_status_check",
      sql`${table.status} IN ('open', 'in_progress', 'resolved', 'closed')`
    ),
    check("tickets_version_check", sql`${table.version} >= 1`),
  ]
);

export const comments = pgTable(
  "comments",
  {
    id: serial("id").primaryKey(),
    ticketId: integer("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    isInternal: boolean("is_internal").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("comments_ticket_id_idx").on(table.ticketId),
    index("comments_ticket_created_idx").on(table.ticketId, table.createdAt),
    check(
      "comments_body_len_check",
      sql`char_length(${table.body}) >= 1 AND char_length(${table.body}) <= 5000`
    ),
  ]
);

export const ticketEvents = pgTable(
  "ticket_events",
  {
    id: serial("id").primaryKey(),
    ticketId: integer("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    eventType: text("event_type", { enum: EVENT_TYPES }).notNull(),
    oldValue: text("old_value"),
    newValue: text("new_value"),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ticket_events_ticket_id_idx").on(table.ticketId),
    index("ticket_events_ticket_created_idx").on(
      table.ticketId,
      table.createdAt
    ),
    check(
      "ticket_events_type_check",
      sql`${table.eventType} IN ('ticket_created', 'status_change', 'priority_change', 'assignment_change', 'comment_added')`
    ),
  ]
);
