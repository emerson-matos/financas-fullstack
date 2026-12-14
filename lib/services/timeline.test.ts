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
        startDate: new Date(2024, 0, 1),
        endDate: new Date(2024, 0, 31),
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

    it("sends local calendar days late in the evening and at month end", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      // 22:15 local on 30/11: toISOString() would already say 01/12 in UTC-3.
      vi.setSystemTime(new Date(2026, 10, 30, 22, 15));
      try {
        mockApi.get.mockResolvedValueOnce({ data: { content: [] } });

        await timelineService.getTimeline({
          startDate: new Date(2026, 10, 1),
          endDate: new Date(),
        });

        expect(mockApi.get).toHaveBeenCalledWith("/timeline", {
          params: expect.objectContaining({
            start_date: "2026-11-01",
            end_date: "2026-11-30",
          }),
        });
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
