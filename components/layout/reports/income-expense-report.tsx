import { LucideBarChart2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  type LegendPayload,
  XAxis,
  YAxis,
} from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { useTransactionsForChart } from "@/hooks/use-transactions";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";

// No `icon` on purpose: ChartLegendContent/ChartTooltipContent render a
// config icon *instead of* the color swatch, which left the legend without
// any way to tell which bar is which. Income is green and expense red, in
// both themes, so the colors carry their meaning.
export const incomeExpenseChartConfig = {
  income: {
    label: "Receitas",
    color: "oklch(0.627 0.194 149.214)",
  },
  expense: {
    label: "Despesas",
    color: "oklch(0.577 0.245 27.325)",
  },
} satisfies ChartConfig;

const chartConfig = incomeExpenseChartConfig;

// Recharts sorts legend items alphabetically by default ("expense" before
// "income"); keep them in the same order as the bars.
const SERIES_ORDER = Object.keys(incomeExpenseChartConfig);
export const sortIncomeExpenseLegend = (item: LegendPayload) =>
  SERIES_ORDER.indexOf(String(item.dataKey));

export function IncomeExpenseReport() {
  const {
    data: transactions,
    isLoading,
    isError,
    refetch,
  } = useTransactionsForChart();

  if (isLoading) {
    return <Skeleton className="h-[350px] w-full" />;
  }

  if (isError) {
    return (
      <div className="flex h-[350px] w-full flex-col items-center justify-center gap-4 text-muted-foreground">
        <p>Ocorreu um erro ao carregar os dados.</p>
        <Button onClick={() => refetch()}>Tentar Novamente</Button>
      </div>
    );
  }

  const monthlyData =
    transactions?.reduce(
      (acc, transaction) => {
        const month = new Date(transaction.transacted_at).toLocaleString(
          "pt-BR",
          {
            month: "short",
          },
        );
        const monthData = acc.find((item) => item.name === month) || {
          name: month,
          income: 0,
          expense: 0,
        };

        if (transaction.amount > 0) {
          monthData.income += transaction.amount;
        } else {
          monthData.expense += Math.abs(transaction.amount);
        }

        if (!acc.find((item) => item.name === month)) {
          acc.push(monthData);
        }

        return acc;
      },
      [] as Array<{ name: string; income: number; expense: number }>,
    ) || [];

  const isEmpty = !monthlyData.length;

  const currency = transactions?.[0]?.account?.currency || "BRL";
  const formatMoney = (value: number) => formatCurrency(value, currency);

  return (
    <div className="grow">
      {isEmpty ? (
        <div className="flex h-[350px] w-full flex-col items-center justify-center gap-2 text-muted-foreground">
          <LucideBarChart2 className="w-8 h-8" />
          <p className="text-sm sm:text-lg font-medium text-center">
            Não há dados de receitas ou despesas para o período selecionado
          </p>
          <p className="text-xs sm:text-sm text-center px-4">
            Tente alterar os filtros ou adicionar novas transações.
          </p>
        </div>
      ) : (
        <ChartContainer config={chartConfig} className="h-[350px] w-full">
          <BarChart
            data={monthlyData}
            margin={{ top: 20, right: 10, left: 10, bottom: 5 }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="name"
              tickLine={false}
              axisLine={false}
              tickMargin={10}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickFormatter={(value) => formatMoney(value)}
              width={96}
            />
            <ChartTooltip
              content={<ChartTooltipContent valueFormatter={formatMoney} />}
            />
            <ChartLegend
              content={<ChartLegendContent />}
              itemSorter={sortIncomeExpenseLegend}
            />
            <Bar
              dataKey="income"
              fill="var(--color-income)"
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="expense"
              fill="var(--color-expense)"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ChartContainer>
      )}
    </div>
  );
}
