import { describe, it, expect, afterEach, vi } from "vitest";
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
    // Assigning undefined to process.env stores the string "undefined".
    if (ORIGINAL_URL === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = ORIGINAL_URL;
    vi.unstubAllEnvs();
  });

  it("does not allow localhost:54321 in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefgh.supabase.co";
    const rules = await nextConfig.headers!();
    const csp = rules
      .find((r) => r.source === "/(.*)")!
      .headers.find((h) => h.key === "Content-Security-Policy")!.value;

    expect(csp).not.toContain("localhost");
  });

  it("allows the local Supabase stack outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const connectSrc = (await cspDirective("connect-src")).split(" ");

    expect(connectSrc).toContain("http://localhost:54321");
    expect(connectSrc).toContain("ws://localhost:54321");
    expect(connectSrc).toContain("wss://localhost:54321");
  });

  it("allows the Google Analytics hosts production QA saw blocked", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const connectSrc = (await cspDirective("connect-src")).split(" ");
    const imgSrc = (await cspDirective("img-src")).split(" ");

    expect(connectSrc).toContain("https://stats.g.doubleclick.net");
    expect(imgSrc).toContain("https://www.google.com");
    expect(imgSrc).toContain("https://www.google.com.br");
    expect(imgSrc).toContain("https://www.googletagmanager.com");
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
