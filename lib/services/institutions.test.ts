import { describe, it, expect, vi } from "vitest";

import { api } from "@/lib/api";

import { institutionService } from "./institutions";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn() } }));

describe("institutionService", () => {
  it("reads /institutions and returns its data", async () => {
    const page = {
      content: [{ id: "i1", user_id: null, name: "Nubank", short_name: "Nubank", code: "260", color: null }],
      page: { size: 1, total_elements: 1, total_pages: 1, number: 0 },
    };
    vi.mocked(api.get).mockResolvedValueOnce({ data: page });

    await expect(institutionService.getInstitutions()).resolves.toEqual(page);
    expect(api.get).toHaveBeenCalledWith("/institutions");
  });
});
