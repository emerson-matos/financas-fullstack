import { expect, test } from "@playwright/test";

import {
  SUPABASE_AUTH_COOKIE,
  loginWithTestAccount,
  submitLoginForm,
} from "@/e2e/support";

// Runs in the "auth" project: fresh, logged-out contexts, after every other
// spec (logging out revokes all of the account's sessions).

test("a wrong password shows the translated error", async ({ page }) => {
  // A made-up account: no failed attempts recorded against the real one.
  await submitLoginForm(page, "e2e-wrong-password@example.com", "senha-errada");

  await expect(
    page.getByRole("alert").filter({ hasText: "E-mail ou senha incorretos." }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/login/);
});

test("logging in reaches the dashboard", async ({ page }) => {
  await loginWithTestAccount(page);
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/dashboard(\/|$)/);
});

test("logged out, / makes no /api requests", async ({ page }) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/")) apiRequests.push(pathname);
  });

  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Entre ou crie uma conta" }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");

  expect(apiRequests).toEqual([]);
});

test("logging out clears the session", async ({ page, context }) => {
  await loginWithTestAccount(page);
  expect(
    (await context.cookies()).some((c) => SUPABASE_AUTH_COOKIE.test(c.name)),
  ).toBe(true);

  // The user menu trigger is the header button holding the avatar.
  await page
    .getByRole("button")
    .filter({ has: page.locator('[data-slot="avatar"]') })
    .first()
    .click();
  await page.getByRole("menuitem", { name: /Sair/ }).click();

  await page.waitForURL(/\/auth\/login/);
  await expect
    .poll(async () =>
      (await context.cookies())
        .filter((c) => c.name.startsWith("sb-"))
        .map((c) => c.name),
    )
    .toEqual([]);

  const response = await page.request.get("/api/budgets");
  expect(response.status()).toBe(401);
});
