import { TransactionNew } from "@/components/pages/dashboard/transactions/transaction-new";
import { getSafeReturnTo } from "@/lib/safe-return-to";

export default async function TransactionNewPage({
  searchParams,
}: {
  searchParams: Promise<{
    accountId?: string | string[];
    returnTo?: string | string[];
  }>;
}) {
  const { accountId, returnTo } = await searchParams;
  return (
    <TransactionNew
      accountId={typeof accountId === "string" ? accountId : undefined}
      returnTo={getSafeReturnTo(returnTo)}
    />
  );
}
