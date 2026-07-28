import { describe, it, expect, vi, beforeEach } from "vitest";
import type { MockedObject } from "vitest";
import { splitProposalsService } from "./split-proposals";
import type { SplitProposal } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import { api } from "@/lib/api";

const mockApi = api as MockedObject<typeof api>;

describe("splitProposalsService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getProposals", () => {
    it("should fetch proposals for a group", async () => {
      const proposal: SplitProposal = {
        id: "prop-1",
        transaction_id: "txn-1",
        group_id: "group-1",
        status: "pending",
        created_at: "2024-01-01",
        updated_at: "2024-01-01",
        created_by: "user-1",
      };
      const mockData = { content: [proposal], totalElements: 1, totalPages: 1 };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await splitProposalsService.getProposals("group-1");

      expect(mockApi.get).toHaveBeenCalledWith("/groups/group-1/proposals");
      expect(result).toEqual(mockData);
    });
  });

  describe("approveProposal", () => {
    it("should approve a proposal", async () => {
      mockApi.post.mockResolvedValueOnce({ data: undefined });

      await splitProposalsService.approveProposal("prop-1");

      expect(mockApi.post).toHaveBeenCalledWith("/proposals/prop-1/approve");
    });
  });

  describe("rejectProposal", () => {
    it("should reject a proposal", async () => {
      mockApi.post.mockResolvedValueOnce({ data: undefined });

      await splitProposalsService.rejectProposal("prop-1");

      expect(mockApi.post).toHaveBeenCalledWith("/proposals/prop-1/reject");
    });
  });
});
