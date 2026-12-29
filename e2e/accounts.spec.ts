import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  clickSidebar,
  deleteAccountDeep,
  openApp,
  uniqueName,
  waitForApi,
} from "@/e2e/support";

// Accounts and banks: several accounts and cards per bank, the name rule per
// bank and type, and the create form's bank picker.

async function nubankId(request: APIRequestContext): Promise<string> {
  const res = await request.get("/api/institutions");
  expect(res.status()).toBe(200);
  const content: Array<{ id: string; code: string | null }> = (await res.json())
    .data.content;
  const nubank = content.find((institution) => institution.code === "260");
  expect(nubank, "Nubank is in the shared catalog").toBeTruthy();
  return nubank!.id;
}

test("a bank can hold an account and a card with the same name", async ({
  request,
}) => {
  const institution_id = await nubankId(request);
  const name = uniqueName("Nubank");
  const created: string[] = [];
  const create = (data: Record<string, unknown>) =>
    request.post("/api/accounts", {
      data: { identification: name, currency: "BRL", ...data },
    });

  try {
    const checking = await create({ kind: "CHECKING", institution_id });
    expect(checking.status()).toBe(201);
    created.push((await checking.json()).data.id);

    const card = await create({ kind: "CREDIT_CARD", institution_id });
    expect(card.status()).toBe(201);
    created.push((await card.json()).data.id);

    // Same bank, same type, same name: refused with a clear reason.
    const duplicate = await create({ kind: "CHECKING", institution_id });
    expect(duplicate.status()).toBe(409);
    expect((await duplicate.json()).errorKey).toBe("duplicate_account");

    // The same name without a bank is a different account.
    const noBank = await create({ kind: "CHECKING" });
    expect(noBank.status()).toBe(201);
    created.push((await noBank.json()).data.id);
  } finally {
    for (const id of created) await deleteAccountDeep(request, id);
  }
});

test("the create form suggests a name and can add another account of the same bank", async ({
  page,
  request,
}) => {
  const institution_id = await nubankId(request);
  let id: string | undefined;
  try {
    await openApp(page);
    await clickSidebar(page, "Contas");
    await page.getByRole("button", { name: "Nova Conta" }).click();
    await page.waitForURL(/\/dashboard\/accounts\/new$/);

    await page.getByRole("combobox", { name: "Tipo de Conta" }).click();
    await page.getByRole("option", { name: "Conta Corrente" }).click();
    await page.getByRole("combobox", { name: "Banco" }).click();
    await page.getByRole("option", { name: "Nubank", exact: true }).click();

    const nameField = page.getByLabel("Identificação da Conta");
    await expect(nameField).toHaveValue("Nubank Conta");

    // Keep the run prefix in the name so the cleanup can find it.
    const name = uniqueName("Nubank Conta");
    await nameField.fill(name);
    const created = waitForApi(page, "POST", /^\/api\/accounts$/);
    await page.getByRole("button", { name: "Criar e adicionar outra" }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    const body = await response.json();
    id = body.data.id;
    expect(body.data.institution_id).toBe(institution_id);

    // Still on the form, ready for the next account of the same bank.
    await expect(page).toHaveURL(/\/dashboard\/accounts\/new$/);
    await expect(nameField).toHaveValue("");
    await expect(page.getByRole("combobox", { name: "Banco" })).toContainText(
      "Nubank",
    );

    await clickSidebar(page, "Contas");
    await page.waitForURL(/\/dashboard\/accounts$/);
    await expect(
      page.getByTestId(`account-group-${institution_id}`).getByText(name, {
        exact: true,
      }),
    ).toBeVisible();
  } finally {
    if (id) await deleteAccountDeep(request, id);
  }
});
