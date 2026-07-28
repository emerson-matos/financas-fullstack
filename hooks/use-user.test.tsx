import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useAuthUser,
  useUser,
  useUserProfile,
  useUpdateUserProfile,
  useCompleteOnboarding,
} from "./use-user";
import { userService } from "@/lib/services/user";
import { createClient } from "@/lib/supabase/client";
import type { AppUser, WelcomeFormData } from "@/lib/types";

vi.mock("@/lib/services/user", () => ({
  userService: {
    getCurrentUser: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    completeOnboarding: vi.fn(),
  },
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(),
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

describe("useAuthUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should expose the current supabase user once loaded", async () => {
    const mockUser = { id: "user-1", email: "user@example.com" };
    const unsubscribe = vi.fn();
    vi.mocked(createClient).mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser } }),
        onAuthStateChange: vi.fn().mockReturnValue({
          data: { subscription: { unsubscribe } },
        }),
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    const { result, unmount } = renderHook(() => useAuthUser());

    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.user).toEqual(mockUser);

    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });
});

describe("useUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch the current app user", async () => {
    const mockUser: AppUser = {
      id: "user-1",
      email: "user@example.com",
      name: "Jane",
      picture: null,
      onboardingCompleted: true,
      defaultCurrency: "BRL",
      createdAt: "2024-01-01",
    };
    vi.mocked(userService.getCurrentUser).mockResolvedValueOnce(mockUser);

    const { result } = renderHook(() => useUser(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mockUser);
  });
});

describe("useUserProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch the user profile", async () => {
    const mockProfile = { id: "user-1" } as AppUser;
    vi.mocked(userService.getProfile).mockResolvedValueOnce(mockProfile);

    const { result } = renderHook(() => useUserProfile(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(userService.getProfile).toHaveBeenCalled();
  });
});

describe("useUpdateUserProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should update the profile", async () => {
    const mockResponse = { id: "user-1", name: "New Name" } as AppUser;
    vi.mocked(userService.updateProfile).mockResolvedValueOnce(mockResponse);

    const { result } = renderHook(() => useUpdateUserProfile(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ name: "New Name" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(userService.updateProfile).toHaveBeenCalledWith({
      name: "New Name",
    });
  });
});

describe("useCompleteOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should complete onboarding", async () => {
    const mockUser: AppUser = {
      id: "user-1",
      email: "user@example.com",
      name: "Jane",
      picture: null,
      onboardingCompleted: true,
      defaultCurrency: "BRL",
      createdAt: "2024-01-01",
    };
    vi.mocked(userService.completeOnboarding).mockResolvedValueOnce(mockUser);

    const { result } = renderHook(() => useCompleteOnboarding(), {
      wrapper: createWrapper(),
    });

    const input: WelcomeFormData = {
      preferredCurrency: "BRL",
      budgetingGoals: ["expense-tracking"],
      notificationPreferences: {
        emailReports: true,
        budgetAlerts: true,
        transactionReminders: false,
      },
      firstAccount: { name: "Checking", kind: "CHECKING", initialAmount: 0 },
    };

    result.current.mutate(input);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(userService.completeOnboarding).toHaveBeenCalledWith(input);
    expect(result.current.data).toEqual(mockUser);
  });
});
