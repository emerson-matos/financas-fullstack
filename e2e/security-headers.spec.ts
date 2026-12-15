import { expect, test } from "@playwright/test";

import {
  BYPASS_HEADER,
  SUPABASE_AUTH_COOKIE,
  clickSidebar,
  openApp,
  waitForApi,
} from "@/e2e/support";

test("API responses with user data are never cached", async ({ page }) => {
  const accounts = waitForApi(page, "GET", /^\/api\/accounts$/);
  await page.goto("/dashboard/accounts");
  const response = await accounts;

  expect(response.status()).toBe(200);
  const cacheControl = (await response.allHeaders())["cache-control"] ?? "";
  expect(cacheControl).toContain("private");
  expect(cacheControl).toContain("no-store");
});

test("the session cookie is Secure and SameSite=Lax", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard/home");
  const authCookies = (await context.cookies()).filter((c) =>
    SUPABASE_AUTH_COOKIE.test(c.name),
  );

  expect(authCookies.length).toBeGreaterThan(0);
  for (const cookie of authCookies) {
    expect({ name: cookie.name, secure: cookie.secure }).toEqual({
      name: cookie.name,
      secure: true,
    });
    expect({ name: cookie.name, sameSite: cookie.sameSite }).toEqual({
      name: cookie.name,
      sameSite: "Lax",
    });
  }
});

test("the CSP connect-src does not allow localhost", async ({ page }) => {
  const response = await page.goto("/dashboard/home");
  const csp = (await response!.allHeaders())["content-security-policy"];
  expect(csp, "Content-Security-Policy header").toBeTruthy();

  const connectSrc = csp
    .split(";")
    .map((directive) => directive.trim().replace(/\s+/g, " "))
    .find((directive) => directive.startsWith("connect-src "));
  expect(connectSrc, "connect-src directive").toBeTruthy();
  expect(connectSrc).not.toContain("localhost");
});

test("logged-in pages cause no CSP violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (
      /Content Security Policy|Refused to (load|connect|execute|apply)/i.test(
        text,
      )
    ) {
      violations.push(`console: ${text}`);
    }
  });
  await page.exposeFunction("__e2eReportCsp", (violation: string) => {
    violations.push(violation);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const report = (
        window as unknown as {
          __e2eReportCsp: (v: string) => void;
        }
      ).__e2eReportCsp;
      report(
        `${event.effectiveDirective} blocked ${event.blockedURI} on ${location.pathname}`,
      );
    });
  });

  // Walk the app the way a user does: land on /dashboard, then the sidebar.
  await openApp(page);
  await page.waitForLoadState("networkidle");
  for (const [item, path] of [
    ["Contas", "/dashboard/accounts"],
    ["Transações", "/dashboard/transactions"],
    ["Orçamentos", "/dashboard/budgets"],
    ["Análises", "/dashboard/reports"],
    ["Importar", "/dashboard/import"],
    ["Resumo", "/dashboard/home"],
  ]) {
    await clickSidebar(page, item);
    await page.waitForURL(`**${path}`);
    await page.waitForLoadState("networkidle");
  }

  // Vercel injects its toolbar script (vercel.live) into preview deployments
  // only; it is not part of the app, and the app's CSP blocking it is fine.
  const VERCEL_TOOLBAR = "https://vercel.live/";
  expect(violations.filter((v) => !v.includes(VERCEL_TOOLBAR))).toEqual([]);
});

test("the Vercel bypass secret is never sent by the browser", async ({
  page,
  baseURL,
}) => {
  // Global setup trades the secret for Vercel's bypass cookie, scoped to the
  // deployment. No request, to any origin (Supabase, Google or the deployment
  // itself), may carry the secret header.
  const base = new URL(baseURL!).origin;
  const requests: {
    origin: string;
    headers: Promise<Record<string, string>>;
  }[] = [];
  page.on("request", (request) => {
    requests.push({
      origin: new URL(request.url()).origin,
      headers: request.allHeaders(),
    });
  });

  for (const path of ["/dashboard/home", "/dashboard/budgets"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }

  const leaks: string[] = [];
  for (const { origin, headers } of requests) {
    if (BYPASS_HEADER in (await headers.catch(() => ({})))) leaks.push(origin);
  }
  expect(leaks).toEqual([]);
  // Meaningful only if the pages talked to other origins too.
  expect(requests.some((r) => r.origin !== base)).toBe(true);
});
