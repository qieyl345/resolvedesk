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
