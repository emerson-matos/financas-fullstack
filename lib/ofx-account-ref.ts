// Server only: uses node:crypto. Import it from route handlers, never from
// a client component.
import { createHash } from "node:crypto";
import type { StatementIdentity } from "@/lib/ofx-statement";

/**
 * The value stored in user_accounts.ofx_account_ref: a SHA-256 of the user,
 * statement type, bank, branch, account type (checking or savings, which
 * often share a number) and account number. The app compares these
 * hashes only, so the number itself is never stored or sent to the browser.
 * It is pseudonymised, not secret: account numbers have few possible values.
 * Null when the statement has no account number.
 */
export function ofxAccountRef(
  userId: string,
  identity: StatementIdentity,
): string | null {
  if (!identity.acctId) return null;
  const parts = [
    "ofx-account-ref:v1",
    userId,
    identity.statement,
    identity.bankCode ?? "",
    identity.branchId ?? "",
    identity.accountType ?? "",
    identity.acctId,
  ];
  return createHash("sha256").update(parts.join("|")).digest("hex");
}
