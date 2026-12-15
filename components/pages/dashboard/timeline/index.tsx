"use client";

import { DashboardShell } from "@/components/layout/dashboard/dashboard-shell";
import { Heading } from "@/components/heading";
import { Separator } from "@/components/ui/separator";
import { TimelineList } from "@/components/layout/timeline/timeline-list";
import type { TimelineEntry } from "@/lib/types";

export function Timeline() {
  const getItemHref = (entry: TimelineEntry) => {
    if (entry.entry_type === "TRANSACTION") {
      return `/dashboard/transactions/${entry.id}`;
    }
    if (entry.highlight_type === "ACCOUNT_CREATED") {
      return `/dashboard/accounts/${entry.account_id}`;
    }
    return undefined;
  };

  return (
    <DashboardShell className="mx-auto space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Heading
        title="Linha do Tempo"
        description="Acompanhe cada marco da sua jornada financeira"
      />
      <Separator />

      <TimelineList getItemHref={getItemHref} />
    </DashboardShell>
  );
}
