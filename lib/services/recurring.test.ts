import { describe, it, expect, vi, beforeEach } from "vitest";
import type { MockedObject } from "vitest";
import { recurringService } from "./recurring";
import type {
  CreateRecurringTemplateRequest,
  RecurringTemplate,
  UpdateRecurringTemplateRequest,
} from "@/lib/types";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

import { api } from "@/lib/api";

const mockApi = api as MockedObject<typeof api>;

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

describe("recurringService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getTemplates", () => {
    it("should fetch all templates", async () => {
      const mockData = { content: [template], totalElements: 1, totalPages: 1 };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await recurringService.getTemplates();

      expect(mockApi.get).toHaveBeenCalledWith("/recurring-templates");
      expect(result).toEqual(mockData);
    });
  });

  describe("getTemplate", () => {
    it("should fetch a single template", async () => {
      mockApi.get.mockResolvedValueOnce({ data: template });

      const result = await recurringService.getTemplate("rt-1");

      expect(mockApi.get).toHaveBeenCalledWith("/recurring-templates/rt-1");
      expect(result).toEqual(template);
    });
  });

  describe("createTemplate", () => {
    it("should create a template", async () => {
      const input: CreateRecurringTemplateRequest = {
        accountId: "acc-1",
        amount: 100,
        currency: "BRL",
        name: "Rent",
        kind: "DEBIT",
        recurrenceRule: "FREQ=MONTHLY",
        nextOccurrence: "2024-02-01",
      };
      mockApi.post.mockResolvedValueOnce({ data: template });

      const result = await recurringService.createTemplate(input);

      expect(mockApi.post).toHaveBeenCalledWith(
        "/recurring-templates",
        input,
      );
      expect(result).toEqual(template);
    });
  });

  describe("updateTemplate", () => {
    it("should update a template", async () => {
      const input: UpdateRecurringTemplateRequest = { amount: 200 };
      const mockResponse = { ...template, amount: 200 };
      mockApi.put.mockResolvedValueOnce({ data: mockResponse });

      const result = await recurringService.updateTemplate("rt-1", input);

      expect(mockApi.put).toHaveBeenCalledWith(
        "/recurring-templates/rt-1",
        input,
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe("deleteTemplate", () => {
    it("should delete a template", async () => {
      mockApi.delete.mockResolvedValueOnce({ data: null });

      await recurringService.deleteTemplate("rt-1");

      expect(mockApi.delete).toHaveBeenCalledWith("/recurring-templates/rt-1");
    });
  });
});
