import { expect, test, type Page } from "@playwright/test";

import {
  brl,
  deleteAccountDeep,
  expectNoCrashScreen,
  uniqueName,
  waitForApi,
  watchPage,
} from "@/e2e/support";

// One account and one transaction, created, edited and deleted through the UI
// in order. Covers the regressions "editing a transaction returned 500" and
// "deletes that looked like failures".
test.describe.configure({ mode: "serial" });

const accountName = uniqueName("Conta");
const transactionName = uniqueName("Transação");
const editedDescription = `${transactionName} editada`;
let accountId: string | undefined;
let transactionId: string | undefined;

test.afterAll(async ({ request }) => {
  // Safety net when a step failed before its own delete ran.
  if (accountId) await deleteAccountDeep(request, accountId);
});

function toastWith(page: Page, text: string) {
  return page.locator("[data-sonner-toast]").filter({ hasText: text });
}

test("create an account: toast, then its page opens", async ({ page }) => {
  const watch = watchPage(page);
  await page.goto("/dashboard/accounts/new");

  await page.getByLabel("Identificação da Conta").fill(accountName);
  const created = waitForApi(page, "POST", /^\/api\/accounts$/);
  await page.getByRole("button", { name: "Criar conta" }).click();

  const response = await created;
  expect(response.status()).toBe(201);
  accountId = (await response.json()).data.id;

  await expect(toastWith(page, "Conta criada com sucesso")).toBeVisible();
  await page.waitForURL(`**/dashboard/accounts/${accountId}`);
  await expect(page.getByRole("heading", { name: accountName })).toBeVisible();
  // Amounts are shown in reais.
  await expect(page.getByText(brl(0)).first()).toBeVisible();

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});

test("create a transaction in it: toast, then navigation", async ({ page }) => {
  test.skip(!accountId, "needs the account from the previous test");
  const watch = watchPage(page);
  await page.goto(`/dashboard/accounts/${accountId}`);
  await page.getByRole("button", { name: "Nova Transação" }).click();
  await page.waitForURL(/\/dashboard\/transactions\/new/);

  // The account picker defaults to the first account; pick ours explicitly.
  await page.getByRole("combobox", { name: /^Conta/ }).click();
  await page.getByRole("option", { name: accountName }).click();
  await page.getByLabel(/^Valor/).fill("12.34");
  await page.getByLabel("Nome da Transação").fill(transactionName);
  await page.getByLabel(/^Descrição/).fill(transactionName);

  const created = waitForApi(page, "POST", /^\/api\/transactions$/);
  await page.getByRole("button", { name: "Criar Transação" }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  transactionId = (await response.json()).data.id;

  await expect(toastWith(page, "Transação criada!")).toBeVisible();
  await page.waitForURL(
    (url) => !url.pathname.startsWith("/dashboard/transactions/new"),
  );

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});

test("edit the transaction: PUT 200 and the change persists", async ({
  page,
}) => {
  test.skip(!transactionId, "needs the transaction from the previous test");
  const watch = watchPage(page);
  const detailsUrl = `/dashboard/accounts/${accountId}/transactions/${transactionId}`;
  await page.goto(detailsUrl);
  await expect(page.getByText(brl(12.34))).toBeVisible();

  await page.getByRole("button", { name: "Editar" }).click();
  await page.waitForURL(`**/dashboard/transactions/${transactionId}/edit`);

  // Wait for the form to load the transaction before typing, or its reset
  // would overwrite the new values.
  const description = page.getByLabel(/^Descrição/);
  await expect(description).toHaveValue(transactionName);
  await page.getByLabel(/^Valor/).fill("45.67");
  await description.fill(editedDescription);

  const updated = waitForApi(
    page,
    "PUT",
    new RegExp(`^/api/transactions/${transactionId}$`),
  );
  await page.getByRole("button", { name: "Salvar Alterações" }).click();
  expect((await updated).status()).toBe(200);
  await expect(toastWith(page, "Transação atualizada!")).toBeVisible();

  await page.goto(detailsUrl);
  await page.reload();
  await expect(page.getByText(editedDescription)).toBeVisible();
  await expect(page.getByText(brl(45.67))).toBeVisible();

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});

test("delete the transaction: confirm, then leave the page", async ({
  page,
}) => {
  test.skip(!transactionId, "needs the transaction from the previous test");
  const watch = watchPage(page);
  await page.goto(
    `/dashboard/accounts/${accountId}/transactions/${transactionId}`,
  );
  await expect(page.getByText(editedDescription)).toBeVisible();

  await page.getByRole("button", { name: "Excluir" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Excluir transação?" });
  await expect(dialog).toBeVisible();

  const deleted = waitForApi(
    page,
    "DELETE",
    new RegExp(`^/api/transactions/${transactionId}$`),
  );
  await dialog.getByRole("button", { name: "Excluir" }).click();
  expect((await deleted).ok()).toBe(true);

  await page.waitForURL(/\/dashboard\/transactions$/);
  await expect(toastWith(page, "Transação excluída")).toBeVisible();
  transactionId = undefined;

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});

test("delete the account: confirm, then leave the page", async ({ page }) => {
  test.skip(!accountId, "needs the account from the first test");
  const watch = watchPage(page);
  await page.goto(`/dashboard/accounts/${accountId}`);
  await expect(page.getByRole("heading", { name: accountName })).toBeVisible();

  await page.getByRole("button", { name: "Excluir" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Excluir conta?" });
  await expect(dialog).toBeVisible();

  const deleted = waitForApi(
    page,
    "DELETE",
    new RegExp(`^/api/accounts/${accountId}$`),
  );
  await dialog.getByRole("button", { name: "Excluir" }).click();
  expect((await deleted).ok()).toBe(true);

  await page.waitForURL(/\/dashboard\/accounts$/);
  await expect(toastWith(page, "Conta excluída")).toBeVisible();
  accountId = undefined;

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});
