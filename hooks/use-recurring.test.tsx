import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useRecurringTemplates,
  useRecurringTemplate,
  useCreateRecurringTemplate,
  useUpdateRecurringTemplate,
  useDeleteRecurringTemplate,
} from "./use-recurring";
import { recurringService } from "@/lib/services/recurring";
import type { RecurringTemplate } from "@/lib/types";

vi.mock("@/lib/services/recurring", () => ({
  recurringService: {
    getTemplates: vi.fn(),
    getTemplate: vi.fn(),
    createTemplate: vi.fn(),
    updateTemplate: vi.fn(),
    deleteTemplate: vi.fn(),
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

const template: RecurringTemplate = {
  id: "rt-1",
  user_id: "user-1",
  account_id: "acc-1",
  amount: 100,
  currency: "BRL",
  name: "Rent",
  kind: "DEBIT",
  recurrence_rule: "FREQ=MONTHLY",
  is_active: true,
  created_at: "2024-01-01",
  updated_at: "2024-01-01",
};

describe("useRecurringTemplates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch and unwrap templates", async () => {
    vi.mocked(recurringService.getTemplates).mockResolvedValueOnce({
      content: [template],
      page: { size: 20, total_elements: 1, total_pages: 1, number: 0 },
    });

    const { result } = renderHook(() => useRecurringTemplates(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual([template]);
  });
});

describe("useRecurringTemplate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch a single template", async () => {
    vi.mocked(recurringService.getTemplate).mockResolvedValueOnce(template);

    const { result } = renderHook(() => useRecurringTemplate("rt-1"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(recurringService.getTemplate).toHaveBeenCalledWith("rt-1");
    expect(result.current.data).toEqual(template);
  });

  it("should not fetch when id is empty", () => {
    const { result } = renderHook(() => useRecurringTemplate(""), {
      wrapper: createWrapper(),
    });

    expect(result.current.isFetching).toBe(false);
    expect(recurringService.getTemplate).not.toHaveBeenCalled();
  });
});

describe("useCreateRecurringTemplate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should create a template", async () => {
    vi.mocked(recurringService.createTemplate).mockResolvedValueOnce(
      template,
    );

    const { result } = renderHook(() => useCreateRecurringTemplate(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({
      accountId: "acc-1",
      amount: 100,
      currency: "BRL",
      name: "Rent",
      kind: "DEBIT",
      recurrenceRule: "FREQ=MONTHLY",
      nextOccurrence: "2024-02-01",
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(recurringService.createTemplate).toHaveBeenCalled();
  });
});

describe("useUpdateRecurringTemplate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should update a template", async () => {
    vi.mocked(recurringService.updateTemplate).mockResolvedValueOnce(
      template,
    );

    const { result } = renderHook(() => useUpdateRecurringTemplate(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ id: "rt-1", data: { amount: 200 } });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(recurringService.updateTemplate).toHaveBeenCalledWith("rt-1", {
      amount: 200,
    });
  });
});

describe("useDeleteRecurringTemplate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should delete a template", async () => {
    vi.mocked(recurringService.deleteTemplate).mockResolvedValueOnce(
      undefined,
    );

    const { result } = renderHook(() => useDeleteRecurringTemplate(), {
      wrapper: createWrapper(),
    });

    result.current.mutate("rt-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(recurringService.deleteTemplate).toHaveBeenCalledWith("rt-1");
  });
});
