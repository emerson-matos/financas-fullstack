import { expect, test, type Page } from "@playwright/test";

import {
  expectNoCrashScreen,
  uniqueName,
  waitForApi,
  watchPage,
} from "@/e2e/support";

test.describe.configure({ mode: "serial" });

const budgetName = uniqueName("Orçamento");
let budgetId: string | undefined;

test.afterAll(async ({ request }) => {
  if (budgetId) await request.delete(`/api/budgets/${budgetId}`);
});

const LIST_PATHS = /^\/api\/(budgets|categories)$/;

function budgetDialog(page: Page) {
  return page.getByRole("dialog", { name: "Criar Orçamento" });
}

test("opening the dialog while budgets and categories load does not crash", async ({
  page,
}) => {
  // Regression: clicking "Criar Orçamento" before /api/budgets and
  // /api/categories answered crashed the page (React error #185).
  const watch = watchPage(page);
  const pending = new Set<string>();
  let started = 0;
  await page.route(
    (url) => LIST_PATHS.test(url.pathname),
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      started++;
      pending.add(path);
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      try {
        await route.fallback();
      } finally {
        pending.delete(path);
      }
    },
  );

  await page.goto("/dashboard/budgets");
  // Both requests are in flight (held by the route), so the click lands while
  // the page is still loading.
  await expect
    .poll(() => [...pending].sort())
    .toEqual(["/api/budgets", "/api/categories"]);
  await page
    .getByRole("button", { name: "Criar Orçamento", exact: true })
    .click();
  await expect(budgetDialog(page)).toBeVisible();
  expect(pending.size).toBeGreaterThan(0);
  await expectNoCrashScreen(page);

  // And still fine once the data arrives.
  await expect.poll(() => pending.size, { timeout: 15_000 }).toBe(0);
  expect(started).toBeGreaterThanOrEqual(2);
  await expect(budgetDialog(page)).toBeVisible();
  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});

test("create a budget with two categories", async ({ page }) => {
  const watch = watchPage(page);
  const categoriesLoaded = waitForApi(page, "GET", /^\/api\/categories$/);
  await page.goto("/dashboard/budgets");
  await categoriesLoaded;

  await page
    .getByRole("button", { name: "Criar Orçamento", exact: true })
    .click();
  const dialog = budgetDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByPlaceholder("Orçamento mensal").fill(budgetName);

  // A budget needs at least one category: the only row can't be removed and
  // the button points to the hint explaining why.
  const removeButtons = dialog.getByRole("button", {
    name: "Remover categoria",
  });
  await expect(removeButtons).toHaveCount(1);
  await expect(removeButtons.first()).toBeDisabled();
  await expect(removeButtons.first()).toHaveAccessibleDescription(
    /precisa ter pelo menos uma categoria/,
  );

  const categorySelects = dialog.getByRole("combobox");
  const amounts = dialog.getByPlaceholder("0,00");

  await categorySelects.nth(0).click();
  await page.getByRole("option").nth(0).click();
  await amounts.nth(0).fill("100");

  await dialog.getByRole("button", { name: "Adicionar" }).click();
  await expect(removeButtons).toHaveCount(2);
  await expect(removeButtons.nth(0)).toBeEnabled();
  await expect(removeButtons.nth(1)).toBeEnabled();

  await categorySelects.nth(1).click();
  await page.getByRole("option").nth(1).click();
  await amounts.nth(1).fill("50");

  const created = waitForApi(page, "POST", /^\/api\/budgets$/);
  await dialog
    .getByRole("button", { name: "Criar orçamento", exact: true })
    .click();
  const response = await created;
  expect(response.status()).toBe(201);
  budgetId = (await response.json()).data.id;

  await expect(dialog).toBeHidden();
  const card = page
    .locator('[data-slot="card"]')
    .filter({ hasText: budgetName });
  await expect(card).toBeVisible();
  await expect(card.getByText("utilizado do orçamento")).toHaveCount(2);
  await expect(card.getByText(/R\$\s100,00/)).toBeVisible();

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});

test("delete the budget: 204 and it's gone", async ({ page }) => {
  test.skip(!budgetId, "needs the budget from the previous test");
  const watch = watchPage(page);
  await page.goto("/dashboard/budgets");
  const card = page
    .locator('[data-slot="card"]')
    .filter({ hasText: budgetName });
  await expect(card).toBeVisible();

  await card.getByRole("button", { name: "Deletar" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Deletar Orçamento" });
  await expect(dialog).toBeVisible();

  const deleted = waitForApi(
    page,
    "DELETE",
    new RegExp(`^/api/budgets/${budgetId}$`),
  );
  await dialog.getByRole("button", { name: "Deletar" }).click();
  expect((await deleted).status()).toBe(204);
  const deletedId = budgetId;
  budgetId = undefined;

  await expect(card).toHaveCount(0);
  const listed = waitForApi(page, "GET", /^\/api\/budgets$/);
  await page.reload();
  expect(
    ((await (await listed).json()).data.content as { id: string }[]).map(
      (b) => b.id,
    ),
  ).not.toContain(deletedId);
  await expect(
    page.locator('[data-slot="card"]').filter({ hasText: budgetName }),
  ).toHaveCount(0);

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});
