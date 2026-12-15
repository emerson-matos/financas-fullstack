// Run the whole suite in the users' timezone (Brazil). CI runs in UTC, where
// date-only bugs (e.g. `new Date("2026-01-01")` rendering as Dec 31) are
// invisible. This must run before anything reads the timezone; test workers
// inherit it from this process's environment. It intentionally overrides an
// ambient TZ (so `TZ=UTC pnpm test` still runs in São Paulo time); set
// VITEST_TZ to run the suite in another timezone on purpose.
process.env.TZ = process.env.VITEST_TZ || "America/Sao_Paulo";

import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: "./setupTests.tsx",
    globals: true,
    silent: "passed-only",
    exclude: [
      "node_modules",
      ".direnv/**",
      "**/.{idea,git,cache,output,temp}/**",
      // Playwright end-to-end specs: run with `pnpm test:e2e`, not vitest.
      "e2e/**",
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      include: ["lib/services/**/*.ts", "hooks/**/*.ts"],
      exclude: ["**/*.test.ts", "**/*.test.tsx"],
    },
  },
});
