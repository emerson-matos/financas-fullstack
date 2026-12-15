import { defineConfig, devices } from "@playwright/test";

import { BYPASS_STATE, STORAGE_STATE } from "@/e2e/support";

/**
 * End-to-end suite (e2e/). Runs against a deployed app: a Vercel preview in CI
 * (.github/workflows/e2e.yml) or production locally. See e2e/README.md.
 *
 * Every test shares one dedicated Supabase test account, so the suite runs
 * serially in a single worker.
 */

const baseURL = process.env.E2E_BASE_URL;
if (!baseURL) {
  throw new Error(
    "E2E_BASE_URL is not set. Point it at the deployment to test, e.g. " +
      "E2E_BASE_URL=https://<preview>.vercel.app pnpm test:e2e (see e2e/README.md).",
  );
}

// One prefix for every record this run creates (accounts, transactions,
// budgets). Set here, in the runner process, so all workers inherit the same
// value; the cleanup teardown deletes leftovers by this prefix.
process.env.E2E_RUN_ID ??= `E2E-${Date.now()}`;

// Contexts that type the real credentials: no traces (they record typed
// values) and no screenshots/videos (they could show the e-mail).
const noArtifacts = {
  trace: "off",
  screenshot: "off",
  video: "off",
} as const;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // Vercel Deployment Protection: trades VERCEL_AUTOMATION_BYPASS_SECRET for
  // Vercel's bypass cookie once and saves it in BYPASS_STATE. No project sends
  // the secret itself (it would reach Supabase and Google too).
  globalSetup: "./e2e/global-setup.ts",
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }], ["github"]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    // Logged out, with only the bypass cookie. "chromium" overrides it with
    // the logged-in state, which setup built on top of this one.
    storageState: BYPASS_STATE,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 30_000,
    actionTimeout: 15_000,
  },
  projects: [
    // Logs in once through the real form and saves the session.
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
      teardown: "cleanup",
      use: { ...devices["Desktop Chrome"], ...noArtifacts },
    },
    // Runs after everything else: deletes leftover E2E records.
    {
      name: "cleanup",
      testMatch: /cleanup\.teardown\.ts/,
      use: { ...devices["Desktop Chrome"], ...noArtifacts },
    },
    {
      name: "chromium",
      testMatch: /.*\.spec\.ts/,
      testIgnore: /auth\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: STORAGE_STATE },
    },
    // Auth flows log in with fresh contexts, and logging out revokes every
    // session of the account (global sign-out), including the saved one, so
    // this project runs last.
    {
      name: "auth",
      testMatch: /auth\.spec\.ts/,
      dependencies: ["setup", "chromium"],
      use: { ...devices["Desktop Chrome"], ...noArtifacts },
    },
  ],
});
