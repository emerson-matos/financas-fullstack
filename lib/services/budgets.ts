import type { Budget, BudgetCreatePayload, PageResponse } from "@/lib/types";

import { api } from "@/lib/api";
import { formatDateOnly } from "@/lib/date-only";

export const budgetService = {
  async getBudgets(params: {
    page?: number;
    size?: number;
    sort?: Array<string>;
  }) {
    const response = await api.get<PageResponse<Budget>>("/budgets", {
      params: {
        sort: params.sort?.join(","),
        page: params.page,
        size: params.size,
      },
    });
    return response.data;
  },

  async getBudget(id: string) {
    const response = await api.get<Budget>(`/budgets/${id}`);
    return response.data;
  },

  async createBudget(data: BudgetCreatePayload) {
    const request = {
      ...data,
      start_date: formatDateOnly(data.start_date),
      end_date: formatDateOnly(data.end_date),
      budget_items: data.budget_items.map((item) => ({
        ...item,
        category: { id: item.category_id },
      })),
    };
    const response = await api.post<Budget>("/budgets", request);
    return response.data;
  },

  async updateBudget(id: string, data: Partial<BudgetCreatePayload>) {
    const request = {
      id: id,
      ...data,
      start_date: data.start_date ? formatDateOnly(data.start_date) : undefined,
      end_date: data.end_date ? formatDateOnly(data.end_date) : undefined,
      budget_items: data.budget_items?.map((item) => ({
        ...item,
        category: { id: item.category_id },
      })),
    };
    const response = await api.put<Budget>(`/budgets/${id}`, request);
    return response.data;
  },

  async deleteBudget(id: string) {
    await api.delete(`/budgets/${id}`);
  },
};
