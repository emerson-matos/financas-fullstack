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
    // The form requires a type; the API still accepts accounts without one
    // (older rows), covered by the test below.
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

  await test.step("create a transaction in it: back to the account", async () => {
    await page.getByRole("button", { name: "Nova Transação" }).click();
    await page.waitForURL(/\/dashboard\/transactions\/new/);

    // Opened from the account, so the form already has it selected.
    await expect(page.getByRole("combobox", { name: /^Conta/ })).toContainText(
      accountName,
    );
    await page.getByLabel(/^Valor/).fill("12.34");
    await page.getByLabel("Nome da Transação").fill(transactionName);
    await page.getByLabel(/^Descrição/).fill(transactionName);

    const created = waitForApi(page, "POST", /^\/api\/transactions$/);
    await page.getByRole("button", { name: "Criar Transação" }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    transactionId = (await response.json()).data.id;

    await expect(toastWith(page, "Transação criada!")).toBeVisible();
    await page.waitForURL(`**/dashboard/accounts/${accountId}`);
    // The account's list and balance refresh without a reload.
    await expect(
      page.getByText(transactionName, { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText("Saldo Atual").locator("..")).toContainText(
      brl(12.34),
    );
  });

  await test.step("open it from the list", async () => {
    await clickSidebar(page, "Transações");
    await page.waitForURL(/\/dashboard\/transactions$/);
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

// Regression: the Transações list used to stay stale (["timeline"] was not
// refreshed after a mutation) until the user pressed F5.
test("a new transaction shows in Transações without reloading", async ({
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

// Regression: accounts without a type used to be missing from the Contas grid.
// The form now requires a type, so create the typeless account through the
// API, as older rows were created.
test("an account created without a type is listed in Contas", async ({
  page,
  request,
}) => {
  const name = uniqueName("Conta sem tipo");
  const created = await request.post("/api/accounts", {
    data: { identification: name, currency: "BRL" },
  });
  expect(created.status()).toBe(201);
  const id: string = (await created.json()).data.id;
  try {
    await openApp(page);
    await clickSidebar(page, "Contas");
    await page.waitForURL(/\/dashboard\/accounts$/);
    // No bank and no type: listed under "Sem banco".
    await expect(
      page.getByTestId("account-group-none").getByText(name, { exact: true }),
    ).toBeVisible();
  } finally {
    await deleteAccountDeep(request, id);
  }
});

// Regression: a name already used by another account of the same type failed
// with a generic "try again" toast; it now shows the reason under the name
// field. Same type on purpose: once institutions land, a card and a checking
// account may share a name.
test("a duplicate account name shows the reason under the field", async ({
  page,
  request,
}) => {
  const name = uniqueName("Conta repetida");
  const created = await request.post("/api/accounts", {
    data: { identification: name, currency: "BRL", kind: "CHECKING" },
  });
  expect(created.status()).toBe(201);
  const id: string = (await created.json()).data.id;
  try {
    await openApp(page);
    await clickSidebar(page, "Contas");
    await page.getByRole("button", { name: "Nova Conta" }).click();
    await page.waitForURL(/\/dashboard\/accounts\/new$/);
    await page.getByLabel("Identificação da Conta").fill(name);
    await page.getByRole("combobox", { name: "Tipo de Conta" }).click();
    await page.getByRole("option", { name: "Conta Corrente" }).click();
    const attempt = waitForApi(page, "POST", /^\/api\/accounts$/);
    await page.getByRole("button", { name: "Criar conta" }).click();
    expect((await attempt).status()).toBe(409);

    await expect(page.getByText(/Você já tem uma conta ou cartão chamado/)).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard\/accounts\/new$/);
  } finally {
    await deleteAccountDeep(request, id);
  }
});
