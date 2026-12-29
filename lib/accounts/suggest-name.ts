import type { AccountKind } from "@/lib/constants";

const KIND_WORD: Record<AccountKind, string> = {
  CHECKING: "Conta",
  SAVINGS: "Poupança",
  CREDIT_CARD: "Cartão",
  INVESTMENT: "Investimentos",
  CASH: "Carteira",
};

const MAX_LENGTH = 50;

/**
 * Name the create form proposes for a new account, such as "Nubank Cartão".
 * Empty when there's nothing to go on yet (no type, or no bank for a type
 * other than cash), so the form leaves the field alone.
 */
export function suggestAccountName(
  kind: AccountKind | undefined,
  bankLabel: string | undefined,
): string {
  if (!kind) return "";
  if (kind === "CASH") return KIND_WORD.CASH;
  if (!bankLabel) return "";
  return `${bankLabel} ${KIND_WORD[kind]}`.slice(0, MAX_LENGTH).trim();
}
