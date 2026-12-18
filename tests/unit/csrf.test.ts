import { describe, it, expect } from "vitest";
import { verifySameOrigin } from "@/lib/csrf";

describe("verifySameOrigin CSRF protection", () => {
  it("allows safe read methods without Origin header", () => {
    const req = new Request("http://localhost:3000/api/tickets", {
      method: "GET",
    });
    expect(verifySameOrigin(req)).toBe(true);
  });

  it("allows state-changing requests with matching Origin and Host", () => {
    const req = new Request("http://localhost:3000/api/tickets", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
      },
    });
    expect(verifySameOrigin(req)).toBe(true);
  });

  it("falls back to Referer when Origin is absent", () => {
    const req = new Request("http://localhost:3000/api/tickets", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        referer: "http://localhost:3000/tickets/new",
      },
    });
    expect(verifySameOrigin(req)).toBe(true);
  });

  it("rejects mismatched Origin or missing Origin/Referer on POST", () => {
    const evilReq = new Request("http://localhost:3000/api/tickets", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://evil.example",
      },
    });
    expect(verifySameOrigin(evilReq)).toBe(false);

    const missingHeadersReq = new Request("http://localhost:3000/api/tickets", {
      method: "POST",
      headers: {
        host: "localhost:3000",
      },
    });
    expect(verifySameOrigin(missingHeadersReq)).toBe(false);
  });
});
