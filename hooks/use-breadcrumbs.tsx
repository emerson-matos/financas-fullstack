import { useMemo } from "react";
import { useAccount } from "@/hooks/use-accounts";
import { useTransaction } from "@/hooks/use-transactions";
import { useRecurringTemplate } from "@/hooks/use-recurring";
import { usePathname } from "next/navigation";
type BreadcrumbItem = {
  title: string;
  link: string;
};
// This allows to add custom title as well
const routeMapping: Record<string, Array<BreadcrumbItem>> = {
  "/dashboard/home": [{ title: "Painel", link: "/dashboard/home" }],
  "/dashboard/accounts": [
    { title: "Painel", link: "/dashboard/home" },
    { title: "Contas", link: "/dashboard/accounts" },
  ],
  "/dashboard/transactions": [
    { title: "Painel", link: "/dashboard/home" },
    { title: "Transações", link: "/dashboard/transactions" },
  ],
  "/dashboard/settings": [
    { title: "Painel", link: "/dashboard/home" },
    { title: "Configurações", link: "/dashboard/settings" },
  ],
  "/dashboard/recurring": [
    { title: "Painel", link: "/dashboard/home" },
    { title: "Recorrências", link: "/dashboard/recurring" },
  ],
};
// Portuguese titles for known path segments (the UI is pt-BR).
const SEGMENT_TITLES: Record<string, { title: string; link?: string }> = {
  dashboard: { title: "Painel" },
  home: { title: "Resumo" },
  accounts: { title: "Contas", link: "/dashboard/accounts" },
  transactions: { title: "Transações", link: "/dashboard/transactions" },
  recurring: { title: "Recorrências", link: "/dashboard/recurring" },
  budgets: { title: "Orçamentos", link: "/dashboard/budgets" },
  reports: { title: "Relatórios", link: "/dashboard/reports" },
  timeline: { title: "Histórico", link: "/dashboard/timeline" },
  import: { title: "Importar", link: "/dashboard/import" },
  export: { title: "Exportar", link: "/dashboard/export" },
  groups: { title: "Grupos", link: "/dashboard/groups" },
  invites: { title: "Convites", link: "/dashboard/invites" },
  settings: { title: "Configurações", link: "/dashboard/settings" },
  profile: { title: "Perfil" },
  details: { title: "Detalhes" },
  edit: { title: "Editar" },
};
const NEW_ITEM_TITLES: Record<string, string> = {
  accounts: "Nova conta",
  transactions: "Nova transação",
  recurring: "Nova recorrência",
  budgets: "Novo orçamento",
};
// Move regex outside function to avoid performance issues
const ACCOUNT_ID_REGEX = /\/dashboard\/accounts\/([^/]+)/;
const TRANSACTION_ID_REGEX = /\/dashboard\/transactions\/([^/]+)/;
const RECURRING_ID_REGEX = /\/dashboard\/recurring\/([^/]+)/;
export function useBreadcrumbs() {
  const pathname = usePathname();
  // Fetch account data if we're on an account details page
  const accountIdMatch = pathname.match(ACCOUNT_ID_REGEX);
  const accountId =
    accountIdMatch && !["new"].includes(accountIdMatch[1])
      ? accountIdMatch[1]
      : null;
  // Fetch transaction data if we're on a transaction page
  const transactionIdMatch = pathname.match(TRANSACTION_ID_REGEX);
  const transactionId =
    transactionIdMatch && !["new"].includes(transactionIdMatch[1])
      ? transactionIdMatch[1]
      : null;

  // Fetch recurring template data if we're on a recurring details/edit page
  const recurringIdMatch = pathname.match(RECURRING_ID_REGEX);
  const recurringId =
    recurringIdMatch && !["new"].includes(recurringIdMatch[1])
      ? recurringIdMatch[1]
      : null;

  // hooks must be called unconditionally in the same order
  const { data: account } = useAccount(accountId || "");
  const { data: transaction } = useTransaction(transactionId || "");
  const { data: recurringTemplate } = useRecurringTemplate(recurringId || "");
  const breadcrumbs = useMemo(() => {
    // Check if we have a custom mapping for this exact path
    if (routeMapping[pathname]) {
      return routeMapping[pathname];
    }
    // If no exact match, fall back to generating breadcrumbs from the path
    const segments = pathname.split("/").filter(Boolean);
    return segments.map((segment, index) => {
      const path = `/${segments.slice(0, index + 1).join("/")}`;
      // Special handling for account details/edit pages
      if (account && accountId && segment === accountId) {
        return {
          title: account.identification,
          link: path,
        };
      }
      // Special handling for transaction pages
      if (transaction && transactionId && segment === transactionId) {
        return {
          title: transaction.description || "Transação",
          link: path,
        };
      }
      // Special handling for recurring template pages
      if (recurringTemplate && recurringId && segment === recurringId) {
        return {
          title: recurringTemplate.name,
          link: path,
        };
      }
      if (segment === "new") {
        return {
          title: NEW_ITEM_TITLES[segments[index - 1]] ?? "Novo",
          link: path,
        };
      }
      const title = SEGMENT_TITLES[segment];
      if (title) {
        return { title: title.title, link: title.link ?? path };
      }
      return {
        title: segment.charAt(0).toUpperCase() + segment.slice(1),
        link: path,
      };
    });
  }, [pathname, account, accountId, transaction, transactionId, recurringTemplate, recurringId]);
  return breadcrumbs;
}
