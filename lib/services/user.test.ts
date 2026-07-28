import { describe, it, expect, vi, beforeEach } from "vitest";
import type { MockedObject } from "vitest";
import { userService } from "./user";
import type { AppUser, AppUserBackend, WelcomeFormData } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

import { api } from "@/lib/api";

const mockApi = api as MockedObject<typeof api>;

const backendUser: AppUserBackend = {
  id: "user-1",
  email: "user@example.com",
  name: "Jane Doe",
  picture: null,
  onboarding_completed: true,
  default_currency: "BRL",
  created_at: "2024-01-01",
};

describe("userService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getProfile", () => {
    it("should fetch the profile", async () => {
      const mockData: AppUser = {
        id: "user-1",
        email: "user@example.com",
        name: "Jane Doe",
        picture: null,
        onboardingCompleted: true,
        defaultCurrency: "BRL",
        createdAt: "2024-01-01",
      };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await userService.getProfile();

      expect(mockApi.get).toHaveBeenCalledWith("/users/profile");
      expect(result).toEqual(mockData);
    });
  });

  describe("getCurrentUser", () => {
    it("should fetch and transform the current user", async () => {
      mockApi.get.mockResolvedValueOnce({ data: backendUser });

      const result = await userService.getCurrentUser();

      expect(mockApi.get).toHaveBeenCalledWith("/users/me");
      expect(result).toEqual({
        id: "user-1",
        email: "user@example.com",
        name: "Jane Doe",
        picture: null,
        onboardingCompleted: true,
        defaultCurrency: "BRL",
        createdAt: "2024-01-01",
      });
    });
  });

  describe("updateProfile", () => {
    it("should update the profile", async () => {
      const input: Partial<AppUser> = { name: "New Name" };
      const mockResponse = { id: "user-1", ...input };
      mockApi.put.mockResolvedValueOnce({ data: mockResponse });

      const result = await userService.updateProfile(input);

      expect(mockApi.put).toHaveBeenCalledWith("/users/profile", input);
      expect(result).toEqual(mockResponse);
    });
  });

  describe("completeOnboarding", () => {
    it("should complete onboarding and transform the response", async () => {
      const input: WelcomeFormData = {
        preferredCurrency: "BRL",
        budgetingGoals: ["expense-tracking"],
        notificationPreferences: {
          emailReports: true,
          budgetAlerts: true,
          transactionReminders: false,
        },
        firstAccount: {
          name: "Checking",
          kind: "CHECKING",
          initialAmount: 0,
        },
      };
      mockApi.put.mockResolvedValueOnce({ data: backendUser });

      const result = await userService.completeOnboarding(input);

      expect(mockApi.put).toHaveBeenCalledWith(
        "/users/complete-onboarding",
        input,
      );
      expect(result.onboardingCompleted).toBe(true);
    });
  });

  describe("deleteUser", () => {
    it("should delete the current user", async () => {
      mockApi.delete.mockResolvedValueOnce({ data: { success: true } });

      const result = await userService.deleteUser();

      expect(mockApi.delete).toHaveBeenCalledWith("/users");
      expect(result).toEqual({ success: true });
    });
  });
});
