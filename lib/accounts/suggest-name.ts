import type { AccountKind } from "@/lib/constants";

const KIND_WORD: Record<AccountKind, string> = {
  CHECKING: "Conta",
  SAVINGS: "Poupança",
  CREDIT_CARD: "Cartão",
  INVESTMENT: "Investimentos",
  CASH: "Carteira",
};

const MAX_LENGTH = 50;

const normalize = (name: string) => name.trim().toLowerCase();

/**
 * Name the create form proposes for a new account, such as "Nubank Cartão".
 * Empty when there's nothing to go on yet (no type, or no bank for a type
 * other than cash), so the form leaves the field alone. `taken` holds the
 * names already used by the user's accounts of the same bank and type; a
 * taken name gets a number ("Nubank Conta 2"), as the server would refuse it.
 */
export function suggestAccountName(
  kind: AccountKind | undefined,
  bankLabel: string | undefined,
  taken: readonly string[] = [],
): string {
  if (!kind) return "";
  let base: string;
  if (kind === "CASH") base = KIND_WORD.CASH;
  else if (!bankLabel) return "";
  else base = `${bankLabel} ${KIND_WORD[kind]}`;

  const used = new Set(taken.map(normalize));
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "" : ` ${n}`;
    const name = `${base.slice(0, MAX_LENGTH - suffix.length).trim()}${suffix}`;
    if (!used.has(normalize(name))) return name;
  }
}
