import { describe, it, expect } from "vitest";
import { CATEGORIES } from "@/lib/constants";
import { createTicketSchema, ticketListQuerySchema } from "@/lib/validators";

describe("createTicketSchema", () => {
  it("accepts valid boundaries (title 5..120, description 10..5000)", () => {
    for (const category of CATEGORIES) {
      const minValid = createTicketSchema.safeParse({
        title: "12345",
        description: "1234567890",
        category,
      });
      expect(minValid.success).toBe(true);
    }

    const maxValid = createTicketSchema.safeParse({
      title: "a".repeat(120),
      description: "b".repeat(5000),
      category: "Hardware",
    });
    expect(maxValid.success).toBe(true);
  });

  it("trims whitespace before checking min lengths", () => {
    const res = createTicketSchema.safeParse({
      title: "  abc  ",
      description: "   short   ",
      category: "Software",
    });
    expect(res.success).toBe(false);
  });

  it("rejects out-of-range title and description or invalid category", () => {
    expect(
      createTicketSchema.safeParse({
        title: "abcd",
        description: "Valid description here",
        category: "Network",
      }).success
    ).toBe(false);

    expect(
      createTicketSchema.safeParse({
        title: "a".repeat(121),
        description: "Valid description here",
        category: "Network",
      }).success
    ).toBe(false);

    expect(
      createTicketSchema.safeParse({
        title: "Valid title",
        description: "123456789",
        category: "Network",
      }).success
    ).toBe(false);

    expect(
      createTicketSchema.safeParse({
        title: "Valid title",
        description: "b".repeat(5001),
        category: "Network",
      }).success
    ).toBe(false);

    expect(
      createTicketSchema.safeParse({
        title: "Valid title",
        description: "Valid description here",
        category: "InvalidCategory",
      }).success
    ).toBe(false);
  });
});

describe("ticketListQuerySchema", () => {
  it("applies safe defaults when empty or invalid params are passed", () => {
    const empty = ticketListQuerySchema.parse({});
    expect(empty).toEqual({
      q: undefined,
      status: undefined,
      priority: undefined,
      category: undefined,
      sort: "newest",
      page: 1,
      pageSize: 15,
    });

    const invalid = ticketListQuerySchema.parse({
      status: "bogus",
      priority: "P9",
      category: "Other",
      sort: "random",
      page: "-5",
      pageSize: "999",
    });
    expect(invalid.status).toBeUndefined();
    expect(invalid.priority).toBeUndefined();
    expect(invalid.category).toBeUndefined();
    expect(invalid.sort).toBe("newest");
    expect(invalid.page).toBe(1);
    expect(invalid.pageSize).toBe(15);
  });
});
