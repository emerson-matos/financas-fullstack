import type { Institution, PageResponse } from "@/lib/types";

import { api } from "@/lib/api";

export const institutionService = {
  async getInstitutions() {
    const response =
      await api.get<PageResponse<Institution>>("/institutions");
    return response.data;
  },
};
