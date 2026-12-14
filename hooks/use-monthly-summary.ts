import { useQuery } from "@tanstack/react-query";
import { endOfMonth, startOfMonth, subMonths } from "date-fns";
import { api } from "@/lib/api";
import { formatDateOnly } from "@/lib/date-only";

interface MonthlySummary {
  month: string;
  categories: Record<string, number>;
  total_income: number;
  total_expense: number;
  net: number;
}

interface UseMonthlySummaryParams {
  months?: number;
  startDate?: Date;
  endDate?: Date;
}

export function useMonthlySummary({
  months = 6,
  startDate,
  endDate,
}: UseMonthlySummaryParams = {}) {
  const end = endDate || endOfMonth(new Date());
  const start = startDate || startOfMonth(subMonths(end, months - 1));
  // Local calendar days, not UTC: `end` is 23:59 local, which toISOString()
  // would push into the next day (and next month) west of UTC.
  const startDay = formatDateOnly(start);
  const endDay = formatDateOnly(end);

  return useQuery({
    queryKey: [
      "reports",
      "monthly-summary",
      {
        startDate: startDay,
        endDate: endDay,
      },
    ],
    queryFn: async () => {
      const response = await api.get<MonthlySummary[]>(
        "/reports/monthly-summary",
        {
          params: {
            start_date: startDay,
            end_date: endDay,
          },
        },
      );
      return response.data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}
