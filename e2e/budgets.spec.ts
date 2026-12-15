import { expect, test, type Page } from "@playwright/test";

import {
  clickSidebar,
  expectNoCrashScreen,
  openApp,
  uniqueName,
  waitForApi,
  watchPage,
} from "@/e2e/support";

const budgetName = uniqueName("Orçamento");
let budgetId: string | undefined;

test.afterAll(async ({ request }) => {
  if (budgetId) await request.delete(`/api/budgets/${budgetId}`);
});

const LIST_PATHS = /^\/api\/(budgets|categories)$/;

function budgetDialog(page: Page) {
  return page.getByRole("dialog", { name: "Criar Orçamento" });
}

function createBudgetButton(page: Page) {
  return page.getByRole("button", { name: "Criar Orçamento", exact: true });
}

/**
 * Holds every /api/budgets and /api/categories request for `ms` before
 * letting it through. Returns a function listing the paths currently held.
 */
async function delayBudgetData(page: Page, ms: number) {
  const pending = new Map<string, number>();
  await page.route(
    (url) => LIST_PATHS.test(url.pathname),
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      pending.set(path, (pending.get(path) ?? 0) + 1);
      await new Promise((resolve) => setTimeout(resolve, ms));
      try {
        await route.fallback();
      } finally {
        const left = (pending.get(path) ?? 1) - 1;
        if (left > 0) pending.set(path, left);
        else pending.delete(path);
      }
    },
  );
  return () => [...pending.keys()].sort();
}

async function expectDialogSurvivesLoading(
  page: Page,
  held: () => string[],
  watch: ReturnType<typeof watchPage>,
) {
  await expect(budgetDialog(page)).toBeVisible();
  expect(held().length).toBeGreaterThan(0);
  await expectNoCrashScreen(page);

  // And still fine once the data arrives.
  await expect.poll(held, { timeout: 15_000 }).toEqual([]);
  await expect(budgetDialog(page)).toBeVisible();
  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
}

// Regression: clicking "Criar Orçamento" before /api/budgets and
// /api/categories answered crashed the page (React error #185). QA hit it by
// opening Orçamentos from the sidebar and clicking right away.
test("Criar Orçamento right after opening Orçamentos from the sidebar, while budgets and categories load, does not crash", async ({
  page,
}) => {
  const watch = watchPage(page);
  // Long enough that the home page's /api/budgets request (the budgets page
  // shares it) is still held when the budgets page asks for /api/categories.
  const held = await delayBudgetData(page, 4_000);

  await openApp(page);
  await expect.poll(held).toContain("/api/budgets");
  await clickSidebar(page, "Orçamentos");
  await page.waitForURL(/\/dashboard\/budgets$/);
  await expect.poll(held).toEqual(["/api/budgets", "/api/categories"]);

  await createBudgetButton(page).click();
  await expectDialogSurvivesLoading(page, held, watch);
});

test("a bookmarked /dashboard/budgets URL: Criar Orçamento while loading does not crash", async ({
  page,
}) => {
  const watch = watchPage(page);
  const held = await delayBudgetData(page, 2_000);

  // Opening a bookmark is a full page load straight onto the budgets page.
  await page.goto("/dashboard/budgets");
  await expect.poll(held).toEqual(["/api/budgets", "/api/categories"]);

  await createBudgetButton(page).click();
  await expectDialogSurvivesLoading(page, held, watch);
});

test("create a budget with two categories, then delete it", async ({
  page,
}) => {
  const watch = watchPage(page);
  await openApp(page);
  const categoriesLoaded = waitForApi(page, "GET", /^\/api\/categories$/);
  await clickSidebar(page, "Orçamentos");
  await page.waitForURL(/\/dashboard\/budgets$/);
  await categoriesLoaded;

  await createBudgetButton(page).click();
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
  // Creating keeps the user on the budgets page.
  await expect(page).toHaveURL(/\/dashboard\/budgets$/);
  const card = page
    .locator('[data-slot="card"]')
    .filter({ hasText: budgetName });
  await expect(card).toBeVisible();
  await expect(card.getByText("utilizado do orçamento")).toHaveCount(2);
  await expect(card.getByText(/R\$\s100,00/)).toBeVisible();

  // Delete it: 204, and it's gone (also after F5).
  await card.getByRole("button", { name: "Deletar" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Deletar Orçamento" });
  await expect(confirm).toBeVisible();

  const deleted = waitForApi(
    page,
    "DELETE",
    new RegExp(`^/api/budgets/${budgetId}$`),
  );
  await confirm.getByRole("button", { name: "Deletar" }).click();
  expect((await deleted).status()).toBe(204);
  const deletedId = budgetId;
  budgetId = undefined;

  await expect(card).toHaveCount(0);
  await expect(page).toHaveURL(/\/dashboard\/budgets$/);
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
