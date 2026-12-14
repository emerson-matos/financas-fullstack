import { describe, it, expect, afterEach } from "vitest";
import nextConfig from "./next.config";

const ORIGINAL_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

async function cspDirective(name: string): Promise<string> {
  const rules = await nextConfig.headers!();
  const csp = rules
    .find((r) => r.source === "/(.*)")!
    .headers.find((h) => h.key === "Content-Security-Policy")!.value;
  const directive = csp
    .split(";")
    .map((d) => d.trim().replace(/\s+/g, " "))
    .find((d) => d.startsWith(`${name} `));
  if (!directive) throw new Error(`missing ${name} in CSP`);
  return directive;
}

describe("Content-Security-Policy", () => {
  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = ORIGINAL_URL;
  });

  it("allows the browser to reach the configured Supabase project (auth + realtime)", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefgh.supabase.co";
    const connectSrc = (await cspDirective("connect-src")).split(" ");

    expect(connectSrc).toContain("https://abcdefgh.supabase.co");
    expect(connectSrc).toContain("wss://abcdefgh.supabase.co");
  });

  it("uses ws:// for a local http Supabase URL", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    const connectSrc = (await cspDirective("connect-src")).split(" ");

    expect(connectSrc).toContain("http://127.0.0.1:54321");
    expect(connectSrc).toContain("ws://127.0.0.1:54321");
  });

  it("falls back to any Supabase project when the URL is not set", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    const connectSrc = (await cspDirective("connect-src")).split(" ");

    expect(connectSrc).toContain("https://*.supabase.co");
    expect(connectSrc).toContain("wss://*.supabase.co");
  });
});
