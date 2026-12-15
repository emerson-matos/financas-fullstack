import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { defaultSidebarConfig } from "./sidebar-config";

const items = defaultSidebarConfig.groups.flatMap((group) => group.items);

describe("defaultSidebarConfig", () => {
  it.each(items.map((item) => [item.title, item.url]))(
    "%s links to an existing dashboard page (%s)",
    (_title, url) => {
      expect(url).toMatch(/^\/dashboard\/[a-z-]+$/);
      const page = join(process.cwd(), "app", "(protected)", url, "page.tsx");
      expect(existsSync(page)).toBe(true);
    },
  );

  it("labels the budgets page as Orçamentos (there is no goals page)", () => {
    const budgets = items.find((item) => item.url === "/dashboard/budgets");
    expect(budgets?.title).toBe("Orçamentos");
    expect(items.some((item) => item.title === "Metas")).toBe(false);
  });
});
