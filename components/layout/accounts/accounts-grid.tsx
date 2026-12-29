"use client";

import type { Account, Institution } from "@/lib/types";
import { AccountCard } from "@/components/layout/accounts/account-card";
import { AccountsSummary } from "@/components/layout/accounts/accounts-summary";
import { useAccounts } from "@/hooks/use-accounts";
import { institutionLabel, useInstitutions } from "@/hooks/use-institutions";
import { Skeleton } from "@/components/ui/skeleton";
import { Building2, Wallet, Landmark } from "lucide-react";

// Order of cards inside a bank: accounts first, cards last.
const typeOrder = [
  "CHECKING",
  "SAVINGS",
  "INVESTMENT",
  "CASH",
  "CREDIT_CARD",
];

interface AccountGroup {
  key: string;
  label: string;
  color: string | null;
  icon: React.ComponentType<{ className?: string }>;
  accounts: Account[];
}

function typeRank(kind: string | null | undefined) {
  const index = typeOrder.indexOf(kind ?? "");
  return index === -1 ? typeOrder.length : index;
}

/**
 * One group per bank, ordered by name, then "Carteira" for cash without a
 * bank, then "Sem banco". Inside a group, accounts come before cards.
 */
export function groupAccountsByInstitution(
  accounts: Account[],
  institutions: Institution[] | undefined,
): AccountGroup[] {
  const byId = new Map((institutions ?? []).map((i) => [i.id, i]));
  const groups = new Map<string, AccountGroup>();

  for (const account of accounts) {
    const institution = account.institution_id
      ? byId.get(account.institution_id)
      : undefined;
    let group: Omit<AccountGroup, "accounts">;
    if (account.institution_id) {
      group = {
        key: account.institution_id,
        // Institutions still loading: don't block the page on the name.
        label: institution ? institutionLabel(institution) : "Banco",
        color: institution?.color ?? null,
        icon: Landmark,
      };
    } else if (account.kind === "CASH") {
      group = { key: "cash", label: "Carteira", color: null, icon: Wallet };
    } else {
      group = { key: "none", label: "Sem banco", color: null, icon: Building2 };
    }
    const existing = groups.get(group.key);
    if (existing) existing.accounts.push(account);
    else groups.set(group.key, { ...group, accounts: [account] });
  }

  const rank = (group: AccountGroup) =>
    group.key === "none" ? 2 : group.key === "cash" ? 1 : 0;

  return [...groups.values()]
    .map((group) => ({
      ...group,
      accounts: [...group.accounts].sort(
        (a, b) =>
          typeRank(a.kind) - typeRank(b.kind) ||
          a.identification.localeCompare(b.identification, "pt-BR"),
      ),
    }))
    .sort(
      (a, b) =>
        rank(a) - rank(b) || a.label.localeCompare(b.label, "pt-BR"),
    );
}

function AccountsGridSkeleton() {
  return (
    <div className="space-y-6">
      {/* Summary skeleton */}
      <Skeleton className="h-24 w-full" />

      {/* Group skeleton */}
      <div className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      </div>
    </div>
  );
}

export function AccountsGrid() {
  const { data: accounts, isLoading } = useAccounts();
  const { data: institutions } = useInstitutions();

  if (isLoading) {
    return <AccountsGridSkeleton />;
  }

  if (!accounts || accounts?.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">
          Nenhuma conta encontrada. Crie sua primeira conta para começar!
        </p>
      </div>
    );
  }

  const groups = groupAccountsByInstitution(accounts, institutions);

  return (
    <div className="space-y-6">
      {/* Summary Card */}
      <AccountsSummary accounts={accounts} />

      {/* Accounts grouped by bank */}
      {groups.map((group) => {
        const Icon = group.icon;
        return (
          <section
            key={group.key}
            data-testid={`account-group-${group.key}`}
            aria-label={group.label}
          >
            <div className="flex items-center gap-2 mb-4">
              {group.color ? (
                <span
                  aria-hidden="true"
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: group.color }}
                />
              ) : (
                <Icon className="h-5 w-5 text-muted-foreground" />
              )}
              <h2 className="text-lg font-semibold">{group.label}</h2>
              <span className="text-sm text-muted-foreground">
                ({group.accounts.length})
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {group.accounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  href={`/dashboard/accounts/${account.id}`}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
