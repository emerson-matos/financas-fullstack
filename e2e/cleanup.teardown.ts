import { expect, test as teardown } from "@playwright/test";

import {
  countUserRecords,
  deleteLeftovers,
  loginWithTestAccount,
} from "@/e2e/support";

// Runs after every other project. Logs in again (the auth project's logout
// revokes the saved session) and deletes, through the app's API, whatever the
// tests left behind: this run's records, and other runs' records older than an
// hour (see isDeletable).
teardown("delete leftover E2E records", async ({ page }) => {
  await loginWithTestAccount(page);
  const deleted = await deleteLeftovers(page.request);
  console.log(
    `E2E cleanup: deleted ${deleted.accounts} account(s), ${deleted.budgets} budget(s)`,
  );

  // E2E_EXPECT_EMPTY=1: also assert the dedicated account holds nothing at
  // all (it only ever holds test data). Used to validate the cleanup.
  if (process.env.E2E_EXPECT_EMPTY === "1") {
    expect(await countUserRecords(page.request)).toEqual({
      accounts: 0,
      transactions: 0,
      budgets: 0,
      budgetItems: 0,
    });
  }
});
