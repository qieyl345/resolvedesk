import { z } from "zod";
import { CATEGORIES, PRIORITIES, STATUSES } from "@/lib/constants";

export const SORT_OPTIONS = [
  "newest",
  "oldest",
  "due_soon",
  "priority",
] as const;
export type TicketSortOption = (typeof SORT_OPTIONS)[number];

export const createTicketSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "Title must be at least 5 characters.")
    .max(120, "Title must be 120 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters.")
    .max(5000, "Description must be 5000 characters or fewer."),
  category: z.enum(CATEGORIES, {
    error: "Please select a valid category.",
  }),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;

export const ticketListQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  status: z
    .union([z.literal("all"), z.enum(STATUSES)])
    .optional()
    .catch("all")
    .transform((v) => (v && v !== "all" ? v : undefined)),
  priority: z
    .union([z.literal("all"), z.enum(PRIORITIES)])
    .optional()
    .catch("all")
    .transform((v) => (v && v !== "all" ? v : undefined)),
  category: z
    .union([z.literal("all"), z.enum(CATEGORIES)])
    .optional()
    .catch("all")
    .transform((v) => (v && v !== "all" ? v : undefined)),
  sort: z.enum(SORT_OPTIONS).optional().catch("newest").default("newest"),
  page: z.coerce.number().int().min(1).optional().catch(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .catch(15)
    .default(15),
});

export type TicketListQuery = z.infer<typeof ticketListQuerySchema>;

export const assignTicketSchema = z.object({
  assigneeId: z
    .union([z.string(), z.null()])
    .transform((v) => {
      if (v === null) return null;
      const trimmed = v.trim();
      return trimmed.length === 0 ? null : trimmed;
    }),
  version: z.coerce.number().int().min(1),
});

export const changePrioritySchema = z.object({
  priority: z.enum(PRIORITIES, {
    error: "Please select a valid priority.",
  }),
  version: z.coerce.number().int().min(1),
});

export const transitionTicketSchema = z.object({
  targetStatus: z.enum(STATUSES, {
    error: "Invalid target status.",
  }),
  version: z.coerce.number().int().min(1),
  assigneeId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  resolutionComment: z
    .string()
    .trim()
    .max(5000, "Resolution comment must be 5000 characters or fewer.")
    .optional(),
  reason: z
    .string()
    .trim()
    .max(1000, "Reason must be 1000 characters or fewer.")
    .optional(),
});

export const createCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty.")
    .max(5000, "Comment must be 5000 characters or fewer."),
  isInternal: z.boolean().optional().default(false),
});

