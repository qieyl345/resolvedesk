import { test, expect } from "@playwright/test";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../src/lib/constants";

test.describe("ResolveDesk E2E lifecycle, isolation, security & mobile", () => {
  test("redirects unauthenticated visitors from protected pages to sign-in", async ({
    page,
  }) => {
    await page.goto("/tickets");
    await expect(page).toHaveURL(/\/sign-in/);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("completes full ticket lifecycle across requester and technician with strict isolation and security checks", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const reqB = DEMO_ACCOUNTS[1];
    const origin = baseURL ?? "http://localhost:3000";

    const ctxReqA = await browser.newContext();
    const ctxReqB = await browser.newContext();
    const ctxTech = await browser.newContext();

    const pageA = await ctxReqA.newPage();
    const pageB = await ctxReqB.newPage();
    const pageTech = await ctxTech.newPage();

    try {
      // 1. Verify security headers on landing page
      const homeRes = await pageA.goto("/");
      expect(homeRes).not.toBeNull();
      const headers = homeRes!.headers();
      expect(headers["x-content-type-options"]).toBe("nosniff");
      expect(headers["x-frame-options"]).toBe("DENY");
      expect(headers["referrer-policy"]).toBe(
        "strict-origin-when-cross-origin"
      );
      expect(headers["content-security-policy"]).toContain(
        "frame-ancestors 'none'"
      );

      // 2. Requester A signs in via "Try as requester" demo button
      await pageA.getByRole("button", { name: "Try as requester" }).click();
      await expect(pageA).toHaveURL(/\/tickets$/);

      // 3. Requester A cannot open /dashboard or export CSV
      await pageA.goto("/dashboard");
      await expect(
        pageA.getByText("403 — Technician Access Required")
      ).toBeVisible();

      const reqExportRes = await pageA.request.get("/api/export?range=30");
      expect(reqExportRes.status()).toBe(403);

      // 4. Demo account cannot change password at API level
      const changePwdRes = await pageA.request.post(
        "/api/auth/change-password",
        {
          headers: { origin },
          data: {
            currentPassword: DEMO_PASSWORD,
            newPassword: "AttemptedChange123!",
          },
        }
      );
      expect(changePwdRes.status()).toBe(403);

      // 5. Cross-origin POST is rejected (CSRF protection)
      const csrfRes = await pageA.request.post("/api/tickets", {
        headers: { origin: "https://evil.example" },
        data: {
          title: "Evil cross-origin ticket",
          description: "Should never succeed from another origin.",
          category: "Hardware",
        },
      });
      expect(csrfRes.status()).toBe(403);

      // 6. Requester A creates a new ticket via the UI
      await pageA.goto("/tickets/new");
      await pageA.getByLabel("Title").fill("E2E print spooler hang on floor 2");
      await pageA.getByLabel("Category").selectOption("Printer");
      await pageA
        .getByLabel("Description")
        .fill(
          "Spooler freezes every time a PDF report is queued from synthetic desk 3A."
        );
      await pageA.getByRole("button", { name: "Create ticket" }).click();

      await expect(pageA).toHaveURL(/\/tickets\/\d+$/);
      const ticketUrl = pageA.url();
      const ticketId = ticketUrl.split("/").pop()!;
      await expect(
        pageA.getByRole("heading", { name: "E2E print spooler hang on floor 2" })
      ).toBeVisible();
      await expect(pageA.getByText("SLA: On track")).toBeVisible();

      // 7. Requester B signs in and cannot view Requester A's ticket (UI 404 + API 404)
      await pageB.goto("/sign-in");
      await pageB.getByLabel("Email").fill(reqB.email);
      await pageB.getByLabel("Password").fill(DEMO_PASSWORD);
      await pageB.getByRole("button", { name: "Sign in" }).click();
      await expect(pageB).toHaveURL(/\/tickets$/);

      await pageB.goto(ticketUrl);
      await expect(pageB.getByText("Ticket not found")).toBeVisible();

      const reqBApiRes = await pageB.request.get(`/api/tickets/${ticketId}`);
      expect(reqBApiRes.status()).toBe(404);

      // 8. Technician signs in via "Try as technician" and accesses dashboard + CSV
      await pageTech.goto("/");
      await pageTech
        .getByRole("button", { name: "Try as technician" })
        .click();
      await expect(pageTech).toHaveURL(/\/dashboard$/);
      await expect(
        pageTech.getByRole("heading", { name: "SLA Dashboard" })
      ).toBeVisible();

      const techExportRes = await pageTech.request.get("/api/export?range=30");
      expect(techExportRes.status()).toBe(200);
      expect(techExportRes.headers()["content-type"]).toContain("text/csv");

      // 9. Technician opens Requester A's ticket, posts internal note, starts & resolves
      await pageTech.goto(ticketUrl);
      const internalText =
        "E2E_INTERNAL_ONLY_NOTE: checked spooler log on print-srv-02.";
      await pageTech.getByLabel("Add a comment").fill(internalText);
      await pageTech
        .getByLabel("Internal note (visible to technicians only)")
        .check();
      await pageTech.getByRole("button", { name: "Post comment" }).click();
      await expect(pageTech.getByText(internalText)).toBeVisible();

      // Start work (open -> in_progress)
      await pageTech.getByRole("button", { name: "Start work" }).click();
      await expect(pageTech.getByText("In Progress").first()).toBeVisible();

      // Resolve with public resolution comment
      const resolutionText =
        "E2E_PUBLIC_RESOLUTION: cleared stalled queue and restarted spooler.";
      await pageTech
        .getByLabel("Resolution summary (posted publicly)")
        .fill(resolutionText);
      await pageTech.getByRole("button", { name: "Resolve ticket" }).click();
      await expect(pageTech.getByText(resolutionText)).toBeVisible();
      await expect(pageTech.getByText("Resolved").first()).toBeVisible();

      // 10. Requester A sees resolution, does NOT see internal note, and closes ticket
      await pageA.reload();
      await expect(pageA.getByText(resolutionText)).toBeVisible();
      await expect(pageA.getByText(internalText)).toHaveCount(0);

      const reqADetailRes = await pageA.request.get(`/api/tickets/${ticketId}`);
      expect(reqADetailRes.status()).toBe(200);
      const reqADetailJson = await reqADetailRes.text();
      expect(reqADetailJson).not.toContain(internalText);

      await pageA.getByRole("button", { name: "Close ticket" }).click();
      await expect(pageA.getByText("Ticket Closed")).toBeVisible();
      await expect(
        pageA.getByText("Closed is final", { exact: false })
      ).toBeVisible();
    } finally {
      await ctxReqA.close();
      await ctxReqB.close();
      await ctxTech.close();
    }
  });

  test("works cleanly at 360px mobile width and via keyboard navigation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const tech = DEMO_ACCOUNTS[2];

    // Check landing page has no horizontal overflow at 360px
    await page.goto("/");
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(homeOverflow).toBe(false);

    // Sign in via keyboard on /sign-in
    await page.goto("/sign-in");
    await page.getByLabel("Email").focus();
    await page.keyboard.type(tech.email);
    await page.keyboard.press("Tab");
    await page.keyboard.type(DEMO_PASSWORD);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/(tickets|dashboard)/);

    for (const path of ["/tickets", "/tickets/new", "/dashboard"]) {
      await page.goto(path);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow, `Horizontal overflow on ${path} at 360px`).toBe(
        false
      );
    }
  });
});
