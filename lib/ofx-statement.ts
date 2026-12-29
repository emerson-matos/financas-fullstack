/**
 * Reads who an OFX statement belongs to (bank, statement type, account) and
 * picks the user's account for it. Pure: no I/O and no Node APIs, so the
 * client can import its types. The account number never leaves the server:
 * the import route turns it into a hash (lib/ofx-account-ref.ts).
 */

import type { OfxMatchReason, OfxStatementType } from "@/lib/types";

export interface StatementIdentity {
  statement: OfxStatementType;
  /** 3-digit COMPE code (thc.institutions.code), or null when unknown. */
  bankCode: string | null;
  /** OFX ACCTTYPE for bank statements: CHECKING or SAVINGS. */
  accountType: "CHECKING" | "SAVINGS" | null;
  /** Branch, as digits and letters only. */
  branchId: string | null;
  /** Account number, as digits and letters only. Never log or return it. */
  acctId: string | null;
}

export interface MatchableAccount {
  id: string;
  kind: string | null;
  institutionCode: string | null;
  ofxAccountRef: string | null;
}

export interface AccountMatch {
  reason: OfxMatchReason;
  /** The account to use, when there is exactly one answer. */
  accountId: string | null;
  /** Accounts that fit the statement; the user picks among these. */
  candidateIds: string[];
}

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function child(obj: unknown, key: string): Obj | undefined {
  if (!isObj(obj)) return undefined;
  const value = Array.isArray(obj[key]) ? (obj[key] as unknown[])[0] : obj[key];
  return isObj(value) ? value : undefined;
}

function text(obj: Obj | undefined, key: string): string | null {
  const value = obj?.[key];
  if (typeof value !== "string" && typeof value !== "number") return null;
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
}

/** "0260" -> "260", "33" -> "033"; null unless it is all digits and fits 3. */
export function normalizeBankCode(value: string | null): string | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const stripped = value.replace(/^0+/, "");
  if (stripped === "" || stripped.length > 3) return null;
  return stripped.padStart(3, "0");
}

/** Uppercase, with spaces, dots, dashes and slashes removed. */
export function normalizeAccountPart(value: string | null): string | null {
  if (!value) return null;
  const normalized = value.toUpperCase().replace(/[\s.\-/]/g, "");
  return normalized === "" ? null : normalized;
}

/** The statement's bank, type and account, from ofx-data-extractor output. */
export function readStatementIdentity(data: unknown): StatementIdentity {
  const root = child(data, "OFX") ?? (isObj(data) ? data : undefined);
  const fi = child(child(child(root, "SIGNONMSGSRSV1"), "SONRS"), "FI");
  const fid = text(fi, "FID");

  const card = child(
    child(child(root, "CREDITCARDMSGSRSV1"), "CCSTMTTRNRS"),
    "CCSTMTRS",
  );
  if (card || child(root, "CREDITCARDMSGSRSV1")) {
    const from = child(card, "CCACCTFROM");
    return {
      statement: "CREDIT_CARD",
      bankCode: normalizeBankCode(fid),
      accountType: null,
      branchId: null,
      acctId: normalizeAccountPart(text(from, "ACCTID")),
    };
  }

  const from = child(
    child(child(child(root, "BANKMSGSRSV1"), "STMTTRNRS"), "STMTRS"),
    "BANKACCTFROM",
  );
  const type = text(from, "ACCTTYPE")?.toUpperCase();
  return {
    statement: "BANK",
    bankCode: normalizeBankCode(text(from, "BANKID")) ?? normalizeBankCode(fid),
    accountType: type === "CHECKING" || type === "SAVINGS" ? type : null,
    branchId: normalizeAccountPart(text(from, "BRANCHID")),
    acctId: normalizeAccountPart(text(from, "ACCTID")),
  };
}

function kindsFor(
  identity: StatementIdentity,
  accounts: MatchableAccount[],
): string[] {
  if (identity.statement === "CREDIT_CARD") return ["CREDIT_CARD"];
  const both = ["CHECKING", "SAVINGS"];
  if (!identity.accountType) return both;
  const exact = accounts.some(
    (a) =>
      a.kind === identity.accountType &&
      a.institutionCode === identity.bankCode,
  );
  return exact ? [identity.accountType] : both;
}

/**
 * Picks the account for a statement, never guessing between several:
 * 1. an account the user linked to this statement before (`ref`);
 * 2. otherwise the user's accounts at the statement's bank whose type fits
 *    (card statement -> credit card; bank statement -> checking or savings).
 * `accounts` must be the user's active accounts only.
 */
export function matchAccount(
  identity: StatementIdentity,
  ref: string | null,
  accounts: MatchableAccount[],
): AccountMatch {
  if (ref) {
    const remembered = accounts.find((a) => a.ofxAccountRef === ref);
    if (remembered) {
      return {
        reason: "remembered",
        accountId: remembered.id,
        candidateIds: [remembered.id],
      };
    }
  }

  if (!identity.bankCode) {
    return { reason: "none", accountId: null, candidateIds: [] };
  }

  const kinds = kindsFor(identity, accounts);
  const candidateIds = accounts
    .filter(
      (a) =>
        a.institutionCode === identity.bankCode &&
        a.kind !== null &&
        kinds.includes(a.kind),
    )
    .map((a) => a.id);

  if (candidateIds.length === 1) {
    return { reason: "single", accountId: candidateIds[0], candidateIds };
  }
  if (candidateIds.length > 1) {
    return { reason: "several", accountId: null, candidateIds };
  }
  return { reason: "none", accountId: null, candidateIds: [] };
}
