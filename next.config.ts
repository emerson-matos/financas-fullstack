import type { NextConfig } from "next";

// The browser talks to Supabase directly (signInWithPassword, signUp,
// resetPasswordForEmail, updateUser, realtime), so the CSP must allow the
// project's origin in connect-src: HTTPS for REST/auth and WSS for realtime.
// Derived from NEXT_PUBLIC_SUPABASE_URL so local dev (localhost:54321) and
// production use the right origin; falls back to any *.supabase.co project.
function supabaseConnectSources(): string {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return "https://*.supabase.co wss://*.supabase.co";
  const url = new URL(raw);
  const ws = url.protocol === "https:" ? "wss:" : "ws:";
  return `${url.origin} ${ws}//${url.host}`;
}

// The local Supabase stack (supabase start) on localhost:54321. Only allowed
// outside production so the deployed CSP doesn't whitelist localhost.
function localSupabaseConnectSources(): string {
  if (process.env.NODE_ENV === "production") return "";
  return "http://localhost:54321 ws://localhost:54321 wss://localhost:54321";
}

const nextConfig: NextConfig = {
  // Enable React strict mode for better development experience
  reactStrictMode: true,

  // Security headers
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        {
          key: "X-Content-Type-Options",
          value: "nosniff",
        },
        {
          key: "X-Frame-Options",
          value: "DENY",
        },
        {
          key: "X-XSS-Protection",
          value: "1; mode=block",
        },
        {
          key: "Referrer-Policy",
          value: "strict-origin-when-cross-origin",
        },
        {
          key: "Content-Security-Policy",
          value: `
    script-src 'self' 'unsafe-inline' 'unsafe-eval' 
      https://www.googletagmanager.com 
      https://*.googletagmanager.com 
      https://www.google-analytics.com 
      https://*.google-analytics.com;

    connect-src 'self'
      ${supabaseConnectSources()}
      ${localSupabaseConnectSources()}
      https://www.googletagmanager.com
      https://*.googletagmanager.com 
      https://www.google-analytics.com 
      https://*.google-analytics.com 
      https://analytics.google.com 
      https://*.analytics.google.com
      https://stats.g.doubleclick.net
      https://*.googleusercontent.com
      https://financas.tophatcompany.com.br;

    img-src 'self' data:
      https://*.googleusercontent.com
      https://*.supabase.co
      https://www.google.com
      https://www.google.com.br
      https://www.googletagmanager.com;
  `.replace(/\n/g, ""),
        },
      ],
    },
    {
      source: "/sw.js",
      headers: [
        {
          key: "Content-Type",
          value: "application/javascript; charset=utf-8",
        },
        {
          key: "Cache-Control",
          value: "no-cache, no-store, must-revalidate",
        },
        {
          key: "Content-Security-Policy",
          value: "default-src 'self'; script-src 'self'",
        },
      ],
    },
  ],

  // Optimize for production
  poweredByHeader: false,

  // If you need to allow images from Supabase storage
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};

export default nextConfig;
