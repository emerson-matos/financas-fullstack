import { describe, it, expect, vi, beforeEach } from "vitest";
import type { MockedObject } from "vitest";
import { timelineService } from "./timeline";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

import { api } from "@/lib/api";

const mockApi = api as MockedObject<typeof api>;

describe("timelineService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getTimeline", () => {
    it("should fetch the timeline with default params", async () => {
      const mockData = { content: [], totalElements: 0, totalPages: 0 };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await timelineService.getTimeline();

      expect(mockApi.get).toHaveBeenCalledWith("/timeline", {
        params: {
          page: undefined,
          size: undefined,
          start_date: undefined,
          end_date: undefined,
          account_id: undefined,
        },
      });
      expect(result).toEqual(mockData);
    });

    it("should fetch the timeline with filters", async () => {
      const mockData = { content: [], totalElements: 0, totalPages: 0 };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await timelineService.getTimeline({
        page: 0,
        size: 10,
        startDate: new Date("2024-01-01T00:00:00Z"),
        endDate: new Date("2024-01-31T00:00:00Z"),
        accountId: "acc-1",
      });

      expect(mockApi.get).toHaveBeenCalledWith("/timeline", {
        params: {
          page: 0,
          size: 10,
          start_date: "2024-01-01",
          end_date: "2024-01-31",
          account_id: "acc-1",
        },
      });
      expect(result).toEqual(mockData);
    });
  });
});
