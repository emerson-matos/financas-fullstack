import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useGroups,
  useGroup,
  useCreateGroup,
  useUpdateGroup,
  useDeleteGroup,
  useGroupInvites,
  useCreateGroupInvite,
  useDeleteGroupInvite,
  useGroupTransactions,
  useGroupDebts,
  useSettleDebt,
  useMyInvites,
  useAcceptInvite,
} from "./use-groups";
import { groupsService } from "@/lib/services/groups";
import { api } from "@/lib/api";
import type { Group, GroupInvite } from "@/lib/types";

vi.mock("@/lib/services/groups", () => ({
  groupsService: {
    getGroups: vi.fn(),
    getGroup: vi.fn(),
    createGroup: vi.fn(),
    updateGroup: vi.fn(),
    deleteGroup: vi.fn(),
    getGroupInvites: vi.fn(),
    createGroupInvite: vi.fn(),
    getGroupTransactions: vi.fn(),
    getGroupDebts: vi.fn(),
    settleDebt: vi.fn(),
    getMyInvites: vi.fn(),
    acceptInvite: vi.fn(),
  },
}));

vi.mock("@/lib/api", () => ({
  api: {
    delete: vi.fn(),
  },
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  Wrapper.displayName = "QueryClientWrapper";
  return Wrapper;
};

const group: Group = {
  id: "group-1",
  name: "Household",
  created_at: "2024-01-01",
  updated_at: "2024-01-01",
};

describe("useGroups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch groups", async () => {
    vi.mocked(groupsService.getGroups).mockResolvedValueOnce({
      content: [group],
      page: { size: 20, total_elements: 1, total_pages: 1, number: 0 },
    });

    const { result } = renderHook(() => useGroups(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.content).toEqual([group]);
  });
});

describe("useGroup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch a single group", async () => {
    vi.mocked(groupsService.getGroup).mockResolvedValueOnce({ data: group });

    const { result } = renderHook(() => useGroup("group-1"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.getGroup).toHaveBeenCalledWith("group-1");
  });

  it("should not fetch when id is empty", () => {
    const { result } = renderHook(() => useGroup(""), {
      wrapper: createWrapper(),
    });

    expect(result.current.isFetching).toBe(false);
    expect(groupsService.getGroup).not.toHaveBeenCalled();
  });
});

describe("useCreateGroup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should create a group", async () => {
    vi.mocked(groupsService.createGroup).mockResolvedValueOnce({
      data: group,
    });

    const { result } = renderHook(() => useCreateGroup(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ name: "Household" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.createGroup).toHaveBeenCalledWith({
      name: "Household",
    });
  });
});

describe("useUpdateGroup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should update a group", async () => {
    vi.mocked(groupsService.updateGroup).mockResolvedValueOnce({
      data: group,
    });

    const { result } = renderHook(() => useUpdateGroup(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ id: "group-1", data: { name: "Updated" } });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.updateGroup).toHaveBeenCalledWith("group-1", {
      name: "Updated",
    });
  });
});

describe("useDeleteGroup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should delete a group", async () => {
    vi.mocked(groupsService.deleteGroup).mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useDeleteGroup(), {
      wrapper: createWrapper(),
    });

    result.current.mutate("group-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.deleteGroup).toHaveBeenCalledWith("group-1");
  });
});

describe("useGroupInvites", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch invites for a group", async () => {
    vi.mocked(groupsService.getGroupInvites).mockResolvedValueOnce({
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 0, number: 0 },
    });

    const { result } = renderHook(() => useGroupInvites("group-1"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.getGroupInvites).toHaveBeenCalledWith("group-1");
  });
});

describe("useCreateGroupInvite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should create an invite", async () => {
    vi.mocked(groupsService.createGroupInvite).mockResolvedValueOnce({
      data: { id: "inv-1" } as GroupInvite,
    });

    const { result } = renderHook(() => useCreateGroupInvite(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({
      groupId: "group-1",
      email: "a@b.com",
      role: "member",
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.createGroupInvite).toHaveBeenCalled();
  });
});

describe("useDeleteGroupInvite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should delete an invite via the api client", async () => {
    vi.mocked(api.delete).mockResolvedValueOnce({ data: null });

    const { result } = renderHook(() => useDeleteGroupInvite("group-1"), {
      wrapper: createWrapper(),
    });

    result.current.mutate("inv-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.delete).toHaveBeenCalledWith("/invites/inv-1");
  });
});

describe("useGroupTransactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch transactions for a group", async () => {
    vi.mocked(groupsService.getGroupTransactions).mockResolvedValueOnce({
      content: [],
      totalElements: 0,
      totalPages: 0,
      currentPage: 0,
      pageSize: 20,
    });

    const { result } = renderHook(() => useGroupTransactions("group-1"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.getGroupTransactions).toHaveBeenCalledWith(
      "group-1",
    );
  });
});

describe("useGroupDebts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch debts for a group", async () => {
    vi.mocked(groupsService.getGroupDebts).mockResolvedValueOnce({
      content: [],
    });

    const { result } = renderHook(() => useGroupDebts("group-1"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.getGroupDebts).toHaveBeenCalledWith("group-1");
  });
});

describe("useSettleDebt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should settle a debt", async () => {
    vi.mocked(groupsService.settleDebt).mockResolvedValueOnce({
      data: { id: "debt-1", status: "paid" },
    });

    const { result } = renderHook(() => useSettleDebt("group-1"), {
      wrapper: createWrapper(),
    });

    result.current.mutate("debt-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.settleDebt).toHaveBeenCalledWith("debt-1");
  });
});

describe("useMyInvites", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch pending invites", async () => {
    vi.mocked(groupsService.getMyInvites).mockResolvedValueOnce([]);

    const { result } = renderHook(() => useMyInvites(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.getMyInvites).toHaveBeenCalled();
  });
});

describe("useAcceptInvite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should accept an invite", async () => {
    vi.mocked(groupsService.acceptInvite).mockResolvedValueOnce({
      group_id: "group-1",
      message: "ok",
    });

    const { result } = renderHook(() => useAcceptInvite(), {
      wrapper: createWrapper(),
    });

    result.current.mutate("tok-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(groupsService.acceptInvite).toHaveBeenCalledWith("tok-1");
  });
});
