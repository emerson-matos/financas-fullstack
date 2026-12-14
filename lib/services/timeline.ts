import type { PageResponse, TimelineEntry, TimelineFilter } from "@/lib/types";
import { api } from "@/lib/api";
import { formatDateOnly } from "@/lib/date-only";

export const timelineService = {
  async getTimeline(params: TimelineFilter = {}) {
    const response = await api.get<PageResponse<TimelineEntry>>("/timeline", {
      params: {
        page: params.page,
        size: params.size,
        start_date: params.startDate && formatDateOnly(params.startDate),
        end_date: params.endDate && formatDateOnly(params.endDate),
        account_id: params.accountId,
      },
    });
    return response.data;
  },
};
