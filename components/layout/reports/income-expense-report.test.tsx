import { render, screen } from "@testing-library/react";
import type { LegendPayload } from "recharts";
import { describe, expect, it, vi } from "vitest";

import { ChartContainer, ChartLegendContent } from "@/components/ui/chart";

import {
  incomeExpenseChartConfig,
  sortIncomeExpenseLegend,
} from "./income-expense-report";

// ResponsiveContainer renders nothing at jsdom's 0x0 size.
vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <>{children}</>
    ),
  };
});

// What Recharts hands the legend for the two <Bar>s, alphabetically sorted
// as its default `itemSorter="value"` would.
const payload = [
  { value: "expense", dataKey: "expense", type: "rect", color: "var(--color-expense)" },
  { value: "income", dataKey: "income", type: "rect", color: "var(--color-income)" },
] as LegendPayload[];

describe("IncomeExpenseReport legend", () => {
  it("orders legend items like the bars: Receitas, then Despesas", () => {
    const sorted = [...payload].sort(
      (a, b) =>
        Number(sortIncomeExpenseLegend(a)) - Number(sortIncomeExpenseLegend(b)),
    );

    expect(sorted.map((item) => item.dataKey)).toEqual(["income", "expense"]);
  });

  it("uses green for income and red for expense, without icons", () => {
    expect(incomeExpenseChartConfig.income).not.toHaveProperty("icon");
    expect(incomeExpenseChartConfig.expense).not.toHaveProperty("icon");
    expect(incomeExpenseChartConfig.income.color).toContain("149");
    expect(incomeExpenseChartConfig.expense.color).toContain("27");
  });

  it("renders a color swatch next to each label", () => {
    render(
      <ChartContainer config={incomeExpenseChartConfig}>
        <ChartLegendContent payload={payload} />
      </ChartContainer>,
    );

    for (const [label, color] of [
      ["Receitas", "var(--color-income)"],
      ["Despesas", "var(--color-expense)"],
    ]) {
      const item = screen.getByText(label);
      const swatch = item.querySelector("div");
      expect(swatch).not.toBeNull();
      expect(swatch!.style.backgroundColor).toBe(color);
    }
  });
});
