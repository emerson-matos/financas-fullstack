import { describe, it, expect, vi, beforeEach } from "vitest";
import type { MockedObject } from "vitest";
import { groupsService } from "./groups";
import type {
  CreateGroupInviteRequest,
  Group,
  GroupInvite,
  MemberDebt,
  PendingInvite,
} from "@/lib/types";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

import { api } from "@/lib/api";

const mockApi = api as MockedObject<typeof api>;

const group: Group = {
  id: "group-1",
  name: "Household",
  created_at: "2024-01-01",
  updated_at: "2024-01-01",
};

describe("groupsService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getGroups", () => {
    it("should fetch all groups", async () => {
      const mockData = { content: [group], totalElements: 1, totalPages: 1 };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await groupsService.getGroups();

      expect(mockApi.get).toHaveBeenCalledWith("/groups");
      expect(result).toEqual(mockData);
    });
  });

  describe("getGroup", () => {
    it("should fetch a single group", async () => {
      mockApi.get.mockResolvedValueOnce({ data: group });

      const result = await groupsService.getGroup("group-1");

      expect(mockApi.get).toHaveBeenCalledWith("/groups/group-1");
      expect(result).toEqual({ data: group });
    });
  });

  describe("createGroup", () => {
    it("should create a group", async () => {
      const input: Partial<Group> = { name: "New Group" };
      mockApi.post.mockResolvedValueOnce({ data: group });

      const result = await groupsService.createGroup(input);

      expect(mockApi.post).toHaveBeenCalledWith("/groups", input);
      expect(result).toEqual({ data: group });
    });
  });

  describe("updateGroup", () => {
    it("should update a group", async () => {
      const input: Partial<Group> = { name: "Updated" };
      mockApi.put.mockResolvedValueOnce({ data: group });

      const result = await groupsService.updateGroup("group-1", input);

      expect(mockApi.put).toHaveBeenCalledWith("/groups/group-1", input);
      expect(result).toEqual({ data: group });
    });
  });

  describe("deleteGroup", () => {
    it("should delete a group", async () => {
      mockApi.delete.mockResolvedValueOnce({ data: null });

      await groupsService.deleteGroup("group-1");

      expect(mockApi.delete).toHaveBeenCalledWith("/groups/group-1");
    });
  });

  describe("getGroupInvites", () => {
    it("should fetch invites for a group", async () => {
      const invite: GroupInvite = {
        id: "inv-1",
        group_id: "group-1",
        email: "a@b.com",
        role: "member",
        token: "tok",
        expires_at: "2024-02-01",
        status: "pending",
        created_at: "2024-01-01",
      };
      const mockData = { content: [invite], totalElements: 1, totalPages: 1 };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await groupsService.getGroupInvites("group-1");

      expect(mockApi.get).toHaveBeenCalledWith("/groups/group-1/invites");
      expect(result).toEqual(mockData);
    });
  });

  describe("createGroupInvite", () => {
    it("should create an invite", async () => {
      const input: CreateGroupInviteRequest = {
        groupId: "group-1",
        email: "a@b.com",
        role: "member",
      };
      const mockResponse = { id: "inv-1" };
      mockApi.post.mockResolvedValueOnce({ data: mockResponse });

      const result = await groupsService.createGroupInvite(input);

      expect(mockApi.post).toHaveBeenCalledWith(
        "/groups/group-1/invites",
        input,
      );
      expect(result).toEqual({ data: mockResponse });
    });
  });

  describe("deleteGroupInvite", () => {
    it("should delete an invite", async () => {
      mockApi.delete.mockResolvedValueOnce({ data: null });

      await groupsService.deleteGroupInvite("inv-1");

      expect(mockApi.delete).toHaveBeenCalledWith("/invites/inv-1");
    });
  });

  describe("getGroupTransactions", () => {
    it("should fetch transactions with default pagination", async () => {
      const mockData = {
        content: [],
        totalElements: 0,
        totalPages: 0,
        currentPage: 0,
        pageSize: 20,
      };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await groupsService.getGroupTransactions("group-1");

      expect(mockApi.get).toHaveBeenCalledWith(
        "/groups/group-1/transactions?page=0&size=20",
      );
      expect(result).toEqual(mockData);
    });

    it("should fetch transactions with custom pagination", async () => {
      const mockData = {
        content: [],
        totalElements: 0,
        totalPages: 0,
        currentPage: 1,
        pageSize: 5,
      };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await groupsService.getGroupTransactions(
        "group-1",
        1,
        5,
      );

      expect(mockApi.get).toHaveBeenCalledWith(
        "/groups/group-1/transactions?page=1&size=5",
      );
      expect(result).toEqual(mockData);
    });
  });

  describe("getGroupDebts", () => {
    it("should fetch debts for a group", async () => {
      const debt: MemberDebt = {
        id: "debt-1",
        proposal_id: "prop-1",
        user_id: "user-1",
        amount: 50,
        status: "unpaid",
        created_at: "2024-01-01",
        updated_at: "2024-01-01",
      };
      const mockData = { content: [debt] };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await groupsService.getGroupDebts("group-1");

      expect(mockApi.get).toHaveBeenCalledWith("/groups/group-1/debts");
      expect(result).toEqual(mockData);
    });
  });

  describe("settleDebt", () => {
    it("should settle a debt", async () => {
      const mockResponse = { data: { id: "debt-1", status: "paid" } };
      mockApi.patch.mockResolvedValueOnce(mockResponse);

      const result = await groupsService.settleDebt("debt-1");

      expect(mockApi.patch).toHaveBeenCalledWith("/member-debts/debt-1", {
        status: "paid",
      });
      expect(result).toEqual(mockResponse);
    });
  });

  describe("getMyInvites", () => {
    it("should fetch pending invites for the current user", async () => {
      const invite: PendingInvite = {
        id: "inv-1",
        token: "tok",
        role: "member",
        expires_at: "2024-02-01",
        status: "pending",
        group: { id: "group-1", name: "Household" },
      };
      mockApi.get.mockResolvedValueOnce({ data: [invite] });

      const result = await groupsService.getMyInvites();

      expect(mockApi.get).toHaveBeenCalledWith("/invites/mine");
      expect(result).toEqual([invite]);
    });
  });

  describe("acceptInvite", () => {
    it("should accept an invite", async () => {
      const mockResponse = { group_id: "group-1", message: "ok" };
      mockApi.post.mockResolvedValueOnce({ data: mockResponse });

      const result = await groupsService.acceptInvite("tok-1");

      expect(mockApi.post).toHaveBeenCalledWith("/invites/tok-1/accept");
      expect(result).toEqual(mockResponse);
    });
  });
});
