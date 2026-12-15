import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
  type Response,
} from "@playwright/test";

/** Where the setup project saves the logged-in session (gitignored). */
export const STORAGE_STATE = "e2e/.auth/user.json";

/**
 * Logged-out state holding only Vercel's protection-bypass cookie (when a
 * bypass secret is set), written by global-setup.ts (gitignored).
 */
export const BYPASS_STATE = "e2e/.auth/bypass.json";

/** Header carrying the Vercel bypass secret; must never leave global setup. */
export const BYPASS_HEADER = "x-vercel-protection-bypass";

/** Prefix of every record created by the suite (any run). */
export const E2E_PREFIX = "E2E-";

/**
 * Prefix of the records created by this run, e.g. `E2E-1765800000000`. Set
 * once by playwright.config.ts so every worker shares it.
 */
export function runId(): string {
  const id = process.env.E2E_RUN_ID;
  if (!id) throw new Error("E2E_RUN_ID is not set (see playwright.config.ts)");
  return id;
}

/** A unique, prefixed name for a record created by a test. */
export function uniqueName(label: string): string {
  return `${runId()} ${label} ${Math.random().toString(36).slice(2, 6)}`;
}

export function credentials(): { email: string; password: string } {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "E2E_EMAIL and E2E_PASSWORD must be set to the dedicated test account.",
    );
  }
  return { email, password };
}

/**
 * Sets an input's value without Playwright's `fill`, whose step title and
 * trace record the typed text. Used for the credentials so they never appear
 * in reports, traces or logs. Goes through the native value setter and an
 * `input` event, which React (and react-hook-form) picks up as a change.
 */
export async function fillSecret(locator: Locator, value: string) {
  await locator.click();
  await locator.evaluate((el, v) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    setter.call(input, v);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

/*
 * Navigation convention: user flows start at a natural entry point (`/` to
 * log in, `/dashboard` once logged in) and from there only click what a user
 * would click. Deep links are kept for infrastructure checks, API cleanup and
 * the explicit "bookmarked URL" test.
 */

/**
 * Logs in the way a visitor does: landing page → "Entrar" → "Continuar com
 * e-mail" → e-mail/password form.
 */
export async function submitLoginForm(
  page: Page,
  email: string,
  password: string,
) {
  await page.goto("/");
  await page.getByRole("link", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/auth\/login/);
  await page.getByRole("link", { name: "Continuar com e-mail" }).click();
  await expect(
    page.getByText("Entrar com e-mail", { exact: true }),
  ).toBeVisible();
  await fillSecret(page.getByLabel("E-mail", { exact: true }), email);
  await fillSecret(page.getByLabel("Senha", { exact: true }), password);
  await page.getByRole("button", { name: /^Entrar/ }).click();
}

export async function loginWithTestAccount(page: Page) {
  const { email, password } = credentials();
  await submitLoginForm(page, email, password);
  // Match the path only: the login URL itself carries "?returnTo=/dashboard".
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), {
    timeout: 30_000,
  });
}

/** Logged-in entry point: `/dashboard`, which lands on the home summary. */
export async function openApp(page: Page) {
  await page.goto("/dashboard");
  await page.waitForURL(/\/dashboard\/home$/);
}

/** Clicks an item of the app sidebar, e.g. "Contas" or "Orçamentos". */
export async function clickSidebar(page: Page, name: string) {
  await page
    .locator('[data-sidebar="sidebar"]')
    .getByRole("link", { name, exact: true })
    .click();
}

/** Name pattern of the Supabase session cookie, possibly chunked (`.0`, `.1`). */
export const SUPABASE_AUTH_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

/* -------------------------------------------------------------------------- */
/* Page health                                                                */
/* -------------------------------------------------------------------------- */

export interface PageWatch {
  /** Uncaught exceptions in the page (e.g. React error #185). */
  pageErrors: string[];
  /** /api responses with a 4xx or 5xx status, as "METHOD path -> status". */
  apiErrors: string[];
}

/** Records uncaught page errors and failing /api responses. */
export function watchPage(page: Page): PageWatch {
  const watch: PageWatch = { pageErrors: [], apiErrors: [] };
  page.on("pageerror", (error) => watch.pageErrors.push(error.message));
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.pathname.startsWith("/api/") && response.status() >= 400) {
      watch.apiErrors.push(
        `${response.request().method()} ${url.pathname} -> ${response.status()}`,
      );
    }
  });
  return watch;
}

/** The Next.js error screen shown when a client component crashes. */
export async function expectNoCrashScreen(page: Page) {
  await expect(page.getByText("This page couldn't load")).toHaveCount(0);
  await expect(page.getByText("Application error")).toHaveCount(0);
}

/** Waits for an /api response matching the method and path pattern. */
export function waitForApi(
  page: Page,
  method: string,
  path: RegExp,
): Promise<Response> {
  return page.waitForResponse(
    (r) =>
      r.request().method() === method && path.test(new URL(r.url()).pathname),
  );
}

/** Currency as rendered by Intl pt-BR for BRL, e.g. "R$ 1.234,56". */
export function brl(value: number): RegExp {
  const formatted = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value));
  return new RegExp(`R\\$\\s${formatted.replace(/\./g, "\\.")}`);
}

/* -------------------------------------------------------------------------- */
/* Cleanup through the app's own API                                          */
/* -------------------------------------------------------------------------- */

interface Named {
  id: string;
  identification?: string;
  name?: string;
}

async function listContent<T>(
  request: APIRequestContext,
  path: string,
): Promise<T[]> {
  const response = await request.get(path);
  if (!response.ok()) {
    throw new Error(`GET ${path} failed with ${response.status()}`);
  }
  const body = await response.json();
  return (body?.data?.content ?? []) as T[];
}

async function deleteOrThrow(request: APIRequestContext, path: string) {
  const response = await request.delete(path);
  if (!response.ok() && response.status() !== 404) {
    throw new Error(`DELETE ${path} failed with ${response.status()}`);
  }
}

/** Deletes every transaction of an account, then the account. */
export async function deleteAccountDeep(
  request: APIRequestContext,
  accountId: string,
) {
  for (;;) {
    const transactions = await listContent<Named>(
      request,
      `/api/transactions?account_id=${accountId}&size=100`,
    );
    if (transactions.length === 0) break;
    for (const t of transactions) {
      await deleteOrThrow(request, `/api/transactions/${t.id}`);
    }
  }
  await deleteOrThrow(request, `/api/accounts/${accountId}`);
}

/**
 * Whether a record named `name` belongs to the suite and may be deleted:
 * always for this run's prefix; for other runs' prefixes (`E2E-<ms>`) only
 * when older than an hour, so a crashed run's leftovers go away without
 * touching a run that is still going.
 */
export function isDeletable(name: string | undefined, now = Date.now()) {
  if (!name?.startsWith(E2E_PREFIX)) return false;
  if (name.startsWith(runId())) return true;
  const started = Number(/^E2E-(\d+)/.exec(name)?.[1]);
  return Number.isFinite(started) && now - started > 60 * 60 * 1000;
}

/** Deletes the suite's leftover budgets and accounts (with transactions). */
export async function deleteLeftovers(request: APIRequestContext) {
  const deleted = { budgets: 0, accounts: 0 };

  const budgets = await listContent<Named>(request, "/api/budgets?size=100");
  for (const budget of budgets.filter((b) => isDeletable(b.name))) {
    await deleteOrThrow(request, `/api/budgets/${budget.id}`);
    deleted.budgets++;
  }

  const accounts = await listContent<Named>(request, "/api/accounts?size=100");
  for (const account of accounts.filter((a) => isDeletable(a.identification))) {
    await deleteAccountDeep(request, account.id);
    deleted.accounts++;
  }

  return deleted;
}

/** Counts every account, transaction and budget the logged-in user can list. */
export async function countUserRecords(request: APIRequestContext) {
  const total = async (path: string) => {
    const response = await request.get(path);
    if (!response.ok()) throw new Error(`GET ${path} -> ${response.status()}`);
    const body = await response.json();
    return Number(
      body?.data?.page?.total_elements ?? body?.data?.content?.length,
    );
  };
  const budgets = await listContent<{ budget_items?: unknown[] }>(
    request,
    "/api/budgets?size=100",
  );
  return {
    accounts: await total("/api/accounts?size=1"),
    transactions: await total("/api/transactions?size=1"),
    budgets: budgets.length,
    budgetItems: budgets.reduce((n, b) => n + (b.budget_items?.length ?? 0), 0),
  };
}
