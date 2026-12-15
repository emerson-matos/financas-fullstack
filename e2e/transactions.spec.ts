import { expect, test, type Page } from "@playwright/test";

import {
  brl,
  clickSidebar,
  deleteAccountDeep,
  expectNoCrashScreen,
  openApp,
  uniqueName,
  waitForApi,
  watchPage,
} from "@/e2e/support";

// One user journey, clicking through the UI from /dashboard: create an
// account and a transaction in it, edit the transaction, delete both.
// Covers the regressions "editing a transaction returned 500" and "deletes
// that looked like failures".

const accountName = uniqueName("Conta");
const transactionName = uniqueName("Transação");
const editedDescription = `${transactionName} editada`;
let accountId: string | undefined;

test.afterAll(async ({ request }) => {
  // Safety net when a step failed before its own delete ran.
  if (accountId) await deleteAccountDeep(request, accountId);
});

function toastWith(page: Page, text: string) {
  return page.locator("[data-sonner-toast]").filter({ hasText: text });
}

test("account and transaction lifecycle through the UI", async ({ page }) => {
  test.setTimeout(180_000);
  const watch = watchPage(page);
  let transactionId: string | undefined;

  await test.step("create an account: toast, then its page opens", async () => {
    await openApp(page);
    await clickSidebar(page, "Contas");
    await page.waitForURL(/\/dashboard\/accounts$/);
    await page.getByRole("button", { name: "Nova Conta" }).click();
    await page.waitForURL(/\/dashboard\/accounts\/new$/);

    await page.getByLabel("Identificação da Conta").fill(accountName);
    // The type is optional in the form, but an account without one never
    // shows in the Contas list (app bug, see the fixme test below).
    await page.getByRole("combobox", { name: "Tipo de Conta" }).click();
    await page.getByRole("option", { name: "Conta Corrente" }).click();
    const created = waitForApi(page, "POST", /^\/api\/accounts$/);
    await page.getByRole("button", { name: "Criar conta" }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    accountId = (await response.json()).data.id;

    await expect(toastWith(page, "Conta criada com sucesso")).toBeVisible();
    await page.waitForURL(`**/dashboard/accounts/${accountId}`);
    await expect(
      page.getByRole("heading", { name: accountName }),
    ).toBeVisible();
    // Amounts are shown in reais.
    await expect(page.getByText(brl(0)).first()).toBeVisible();
  });

  await test.step("create a transaction in it: toast, then navigation", async () => {
    await page.getByRole("button", { name: "Nova Transação" }).click();
    await page.waitForURL(/\/dashboard\/transactions\/new/);

    // The form doesn't preselect the account it was opened from (see report):
    // pick it explicitly.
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
    await page.waitForURL(/\/dashboard\/transactions$/);
  });

  await test.step("open it from the list", async () => {
    // F5 first: the list is stale right after creating (app bug, see the
    // fixme test below).
    await page.reload();
    await page.getByText(transactionName, { exact: true }).first().click();
    await page.waitForURL(`**/dashboard/transactions/${transactionId}`);
    await expect(page.getByText(brl(12.34))).toBeVisible();
  });

  await test.step("edit it: PUT 200 and the change persists", async () => {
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

    // Saving goes back to the details page; F5 there shows the saved values.
    await page.waitForURL(`**/dashboard/transactions/${transactionId}`);
    await page.reload();
    await expect(page.getByText(editedDescription).first()).toBeVisible();
    await expect(page.getByText(brl(45.67))).toBeVisible();
  });

  await test.step("delete it: confirm, then leave the page", async () => {
    await page.getByRole("button", { name: "Excluir" }).click();
    const dialog = page.getByRole("alertdialog", {
      name: "Excluir transação?",
    });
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
  });

  await test.step("delete the account: confirm, then leave the page", async () => {
    await clickSidebar(page, "Contas");
    await page.waitForURL(/\/dashboard\/accounts$/);
    await page.getByText(accountName, { exact: true }).click();
    await page.waitForURL(`**/dashboard/accounts/${accountId}`);
    await expect(
      page.getByRole("heading", { name: accountName }),
    ).toBeVisible();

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
    await expect(page.getByText(accountName, { exact: true })).toHaveCount(0);
    accountId = undefined;
  });

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});

// APP BUG (found by this suite, not fixed here): creating, editing or deleting
// a transaction invalidates the ["transactions"] queries but not ["timeline"],
// which backs the Transações list and the account page's list. The list the
// home page cached (staleTime 5 min) is shown as is, so the new transaction
// is missing (and a deleted one stays clickable) until the user presses F5.
// Fix: also invalidate ["timeline"] in the mutations in hooks/use-transactions.ts.
test.fixme("a new transaction shows in Transações without reloading", async ({
  page,
  request,
}) => {
  const name = uniqueName("Conta lista");
  const created = await request.post("/api/accounts", {
    data: { identification: name, currency: "BRL", kind: "CHECKING" },
  });
  const id: string = (await created.json()).data.id;
  try {
    const label = uniqueName("Transação lista");
    await openApp(page);
    await clickSidebar(page, "Transações");
    await page.getByRole("link", { name: "Criar Transação" }).click();
    await page.getByRole("combobox", { name: /^Conta/ }).click();
    await page.getByRole("option", { name }).click();
    await page.getByLabel(/^Valor/).fill("1");
    await page.getByLabel("Nome da Transação").fill(label);
    await page.getByLabel(/^Descrição/).fill(label);
    await page.getByRole("button", { name: "Criar Transação" }).click();
    await page.waitForURL(/\/dashboard\/transactions$/);

    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  } finally {
    await deleteAccountDeep(request, id);
  }
});

// APP BUG (found by this suite, not fixed here): "Tipo de Conta" is optional
// in the new-account form, but the Contas grid only renders the known kinds
// (components/layout/accounts/accounts-grid.tsx, typeOrder), so an account
// saved without a type is counted in "Patrimônio Total" yet never listed: the
// user can't click their way back to it.
test.fixme("an account created without a type is listed in Contas", async ({
  page,
  request,
}) => {
  const name = uniqueName("Conta sem tipo");
  let id: string | undefined;
  try {
    await openApp(page);
    await clickSidebar(page, "Contas");
    await page.getByRole("button", { name: "Nova Conta" }).click();
    await page.getByLabel("Identificação da Conta").fill(name);
    const created = waitForApi(page, "POST", /^\/api\/accounts$/);
    await page.getByRole("button", { name: "Criar conta" }).click();
    id = (await (await created).json()).data.id;
    await page.waitForURL(`**/dashboard/accounts/${id}`);

    await clickSidebar(page, "Contas");
    await page.waitForURL(/\/dashboard\/accounts$/);
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  } finally {
    if (id) await deleteAccountDeep(request, id);
  }
});
