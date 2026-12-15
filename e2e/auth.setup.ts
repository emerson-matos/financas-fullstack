import { test as setup } from "@playwright/test";

import { STORAGE_STATE, loginWithTestAccount } from "@/e2e/support";

// Logs in once through the real login form and saves the session for the
// "chromium" project. No traces/screenshots here (see playwright.config.ts).
setup("log in with the test account", async ({ page }) => {
  await loginWithTestAccount(page);
  await page.context().storageState({ path: STORAGE_STATE });
});
