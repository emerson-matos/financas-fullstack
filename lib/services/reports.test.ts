import { describe, it, expect, vi, beforeEach } from "vitest";
import type { MockedObject } from "vitest";
import { reportService } from "./reports";
import type { NetWorthReportDTOBackend } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

import { api } from "@/lib/api";

const mockApi = api as MockedObject<typeof api>;

describe("reportService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getReport", () => {
    it("should transform the net-worth report", async () => {
      const backend: NetWorthReportDTOBackend = {
        years: [2024],
        data: [{ year: 2024, assets: 1000, liabilities: 200, net_worth: 800 }],
      };
      mockApi.get.mockResolvedValueOnce({ data: backend });

      const result = await reportService.getReport("net-worth");

      expect(mockApi.get).toHaveBeenCalledWith("/reports/net-worth");
      expect(result).toEqual({
        years: [2024],
        data: [{ year: 2024, assets: 1000, liabilities: 200, netWorth: 800 }],
      });
    });

    it("should return raw data for other report types", async () => {
      const mockData = { foo: "bar" };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await reportService.getReport("monthly-summary");

      expect(mockApi.get).toHaveBeenCalledWith("/reports/monthly-summary");
      expect(result).toEqual(mockData);
    });
  });
});
