import { Budgets } from "@/components/pages/dashboard/budgets";

// `action` arrives as a query string (`/dashboard/budgets?action=create`, used
// by the "Criar orçamento" links on the home page), not a route param.
export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  const { action } = await searchParams;
  return <Budgets action={action === "create" ? "create" : undefined} />;
}
