/**
 * TransactionList component
 *
 * Renders a list of financial events using the Timeline feed UX.
 *
 * Props:
 * - limit: Number of rows to fetch/display
 * - accountId: Optional account filter
 *
 * Usage:
 * <TransactionList limit={5} />
 */
"use client";

import { TimelineList } from "@/components/layout/timeline/timeline-list";
import type { TimelineEntry } from "@/lib/types";

interface TransactionListProps {
  accountId?: string;
  limit?: number;
}

export function TransactionList({
  accountId,
  limit,
}: TransactionListProps = {}) {
  const getItemHref = (entry: TimelineEntry) =>
    entry.entry_type === "TRANSACTION"
      ? `/dashboard/${accountId ? `accounts/${accountId}/` : ""}transactions/${entry.id}`
      : undefined;

  return (
    <TimelineList
      accountId={accountId}
      limit={limit}
      getItemHref={getItemHref}
    />
  );
}
