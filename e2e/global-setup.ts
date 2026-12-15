import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import { request, type FullConfig } from "@playwright/test";

import { BYPASS_STATE } from "@/e2e/support";

/**
 * Vercel Deployment Protection: previews answer 302 to the Vercel login
 * unless the request proves it may bypass it. The bypass secret is sent
 * exactly once, here, in a header (never a URL: URLs end up in reports) to the
 * deployment under test, asking Vercel to set its bypass cookie. Every project
 * then starts from BYPASS_STATE, so browsers and API contexts carry only that
 * cookie, which is scoped to the deployment's host: the secret never reaches
 * Supabase, Google Analytics or any other origin.
 *
 * Without VERCEL_AUTOMATION_BYPASS_SECRET (e.g. production's custom domain)
 * this just writes an empty state.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("baseURL is not configured");
  await mkdir(dirname(BYPASS_STATE), { recursive: true });

  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const context = await request.newContext({ baseURL });
  try {
    if (secret) {
      const response = await context.get("/", {
        headers: {
          "x-vercel-protection-bypass": secret,
          "x-vercel-set-bypass-cookie": "true",
        },
        maxRedirects: 0,
      });
      const location = response.headers()["location"] ?? "";
      if (
        response.status() === 401 ||
        /vercel\.com\/(sso-api|login)/.test(location)
      ) {
        throw new Error(
          `Vercel rejected the protection bypass for ${new URL(baseURL).origin} ` +
            `(status ${response.status()}). Check VERCEL_AUTOMATION_BYPASS_SECRET.`,
        );
      }
    }
    await context.storageState({ path: BYPASS_STATE });
  } finally {
    await context.dispose();
  }
}
