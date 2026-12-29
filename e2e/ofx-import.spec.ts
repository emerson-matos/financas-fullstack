import { expect, test, type Page } from "@playwright/test";

import {
  clickSidebar,
  deleteAccountDeep,
  expectNoCrashScreen,
  openApp,
  runId,
  uniqueName,
  waitForApi,
  watchPage,
} from "@/e2e/support";

// Regression: re-importing the same OFX file duplicated every row. The bank's
// FITID now identifies a row; a second import must flag both as duplicates.
// The account is picked per file: bank 9999 is unknown, so the first import
// asks for it, and the second import remembers it from the account number.
test.describe.configure({ mode: "serial" });

const accountName = uniqueName("Conta OFX");
let accountId: string | undefined;

/** A tiny synthetic statement with two FITIDs. No real bank data. */
function syntheticOfx(): Buffer {
  const fitBase = runId().replace(/\D/g, "");
  // Per-run account number, so a crashed run's remembered link never matches.
  const acctId = `E2E${fitBase}`;
  const day = "20261201";
  const memo = (n: number) => `${runId()} OFX ${n}`;
  return Buffer.from(
    [
      "OFXHEADER:100",
      "DATA:OFXSGML",
      "VERSION:102",
      "SECURITY:NONE",
      "ENCODING:USASCII",
      "CHARSET:1252",
      "COMPRESSION:NONE",
      "OLDFILEUID:NONE",
      "NEWFILEUID:NONE",
      "",
      "<OFX>",
      "<SIGNONMSGSRSV1><SONRS><STATUS><CODE>0<SEVERITY>INFO</STATUS>",
      `<DTSERVER>${day}000000[-3:BRT]<LANGUAGE>POR</SONRS></SIGNONMSGSRSV1>`,
      "<BANKMSGSRSV1><STMTTRNRS><TRNUID>1<STATUS><CODE>0<SEVERITY>INFO</STATUS>",
      "<STMTRS><CURDEF>BRL",
      `<BANKACCTFROM><BANKID>9999<ACCTID>${acctId}<ACCTTYPE>CHECKING</BANKACCTFROM>`,
      "<BANKTRANLIST>",
      `<DTSTART>${day}000000[-3:BRT]`,
      `<DTEND>${day}235959[-3:BRT]`,
      "<STMTTRN>",
      "<TRNTYPE>DEBIT",
      `<DTPOSTED>${day}120000[-3:BRT]`,
      "<TRNAMT>-42.50",
      `<FITID>${fitBase}1`,
      `<MEMO>${memo(1)}`,
      "</STMTTRN>",
      "<STMTTRN>",
      "<TRNTYPE>CREDIT",
      `<DTPOSTED>${day}150000[-3:BRT]`,
      "<TRNAMT>100.00",
      `<FITID>${fitBase}2`,
      `<MEMO>${memo(2)}`,
      "</STMTTRN>",
      "</BANKTRANLIST>",
      `<LEDGERBAL><BALAMT>57.50<DTASOF>${day}235959[-3:BRT]</LEDGERBAL>`,
      "</STMTRS></STMTTRNRS></BANKMSGSRSV1>",
      "</OFX>",
      "",
    ].join("\n"),
  );
}

test.beforeAll(async ({ request }) => {
  const response = await request.post("/api/accounts", {
    data: {
      identification: accountName,
      currency: "BRL",
      kind: "CHECKING",
      initial_amount: 0,
    },
  });
  expect(response.status()).toBe(201);
  accountId = (await response.json()).data.id;
});

test.afterAll(async ({ request }) => {
  if (accountId) await deleteAccountDeep(request, accountId);
});

async function uploadStatement(page: Page) {
  await openApp(page);
  await clickSidebar(page, "Importar");
  await page.waitForURL(/\/dashboard\/import$/);

  const parsed = waitForApi(page, "POST", /^\/api\/transactions\/import$/);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Selecionar Arquivos" }).click();
  await (
    await chooser
  ).setFiles({
    name: "e2e-statement.ofx",
    mimeType: "application/x-ofx",
    buffer: syntheticOfx(),
  });
  expect((await parsed).status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "Transações a Importar (2)" }),
  ).toBeVisible();
  return page.getByRole("combobox", { name: "Conta para e2e-statement.ofx" });
}

test("importing a statement asks for the account and creates both rows", async ({
  page,
}) => {
  const watch = watchPage(page);
  const picker = await uploadStatement(page);
  // Unknown bank: nothing is preselected and the import waits for a pick.
  await expect(picker).toContainText("Selecione uma conta");
  await expect(
    page.getByRole("button", { name: "Escolha a conta de cada arquivo" }),
  ).toBeDisabled();

  const rechecked = waitForApi(page, "POST", /^\/api\/transactions\/import$/);
  await picker.click();
  await page.getByRole("option", { name: accountName }).click();
  expect((await rechecked).status()).toBe(200);
  await expect(page.getByText("Duplicada", { exact: true })).toHaveCount(0);

  const imported = waitForApi(page, "POST", /^\/api\/transactions\/bulk$/);
  const remembered = waitForApi(
    page,
    "POST",
    /^\/api\/transactions\/import\/account-ref$/,
  );
  await page.getByRole("button", { name: "Importar 2 Transações" }).click();
  expect((await imported).ok()).toBe(true);
  expect((await remembered).ok()).toBe(true);
  await expect(
    page.getByText("Transações importadas com sucesso!"),
  ).toBeVisible();
  // The import page resets for the next file.
  await expect(page).toHaveURL(/\/dashboard\/import$/);
  await expect(
    page.getByRole("button", { name: "Selecionar Arquivos" }),
  ).toBeVisible();

  const listed = await page.request.get(
    `/api/transactions?account_id=${accountId}&size=50`,
  );
  const rows = (await listed.json()).data.content as { description: string }[];
  expect(rows.map((r) => r.description).sort()).toEqual([
    `${runId()} OFX 1`,
    `${runId()} OFX 2`,
  ]);

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});

test("re-importing the same statement picks the same account and flags both rows as duplicates", async ({
  page,
}) => {
  const watch = watchPage(page);
  const picker = await uploadStatement(page);
  await expect(picker).toContainText(accountName);
  await expect(
    page.getByText("Mesma conta da última importação deste extrato."),
  ).toBeVisible();

  await expect(page.getByText("Duplicada", { exact: true })).toHaveCount(2);
  const importButton = page.getByRole("button", {
    name: "Nenhuma transação nova",
  });
  await expect(importButton).toBeVisible();
  await expect(importButton).toBeDisabled();

  const listed = await page.request.get(
    `/api/transactions?account_id=${accountId}&size=50`,
  );
  expect((await listed.json()).data.content).toHaveLength(2);

  await expectNoCrashScreen(page);
  expect(watch.pageErrors).toEqual([]);
  expect(watch.apiErrors).toEqual([]);
});
