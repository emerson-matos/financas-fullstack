import { ForbiddenException } from "@/lib/api/errors";
import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Duplicate detection for imported (OFX) transactions.
 *
 * Two rules, in order:
 * 1. A row with a FITID (the bank's unique transaction id) is a duplicate
 *    when a transaction with the same (account_id, fit_id) already exists.
 *    The DB enforces this too: `unique_transaction_fit_id_idx` on
 *    (account_id, fit_id) (migration 20251222201500).
 * 2. A row without a FITID falls back to the legacy rule
 *    (account_id, transacted_at, amount, name) against existing active
 *    transactions. Its DB index (`unique_transaction_import_idx`) was dropped
 *    by 20251222201500, so this check now lives only in the app.
 *
 * Within one request, a repeated FITID is a duplicate of the earlier row.
 * Rows without a FITID are not deduplicated against each other: two identical
 * purchases on the same day in one statement are real, distinct transactions.
 */

export interface ImportCandidate {
  account_id: string;
  fit_id?: string | null;
  transacted_at: string;
  amount: number;
  name?: string | null;
}

interface ExistingRow {
  account_id: string;
  fit_id: string | null;
  transacted_at: string;
  amount: number | string;
  name: string | null;
}

// Keeps PostgREST `in.(...)` filters well under URL length limits.
const IN_CHUNK = 200;
// PostgREST caps responses (1000 rows by default); page through larger sets.
const PAGE_SIZE = 1000;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/** The FITID as a trimmed string, or undefined when absent/empty. */
export function normalizeFitId(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const fitId = String(value).trim();
  return fitId === "" ? undefined : fitId;
}

export function fitIdKey(accountId: string, fitId: string): string {
  return `${accountId}|${fitId}`;
}

/**
 * Key for the legacy rule. `transacted_at` is compared as an instant: the DB
 * returns timestamptz in UTC ("...T03:00:00+00:00") while the import sends the
 * São Paulo offset ("...T00:00:00-03:00").
 */
export function legacyKey(
  accountId: string,
  transactedAt: string,
  amount: number | string,
  name: string | null | undefined,
): string {
  const instant = Date.parse(transactedAt);
  const when = Number.isNaN(instant) ? transactedAt : String(instant);
  return `${accountId}|${when}|${Number(amount)}|${name ?? ""}`;
}

/**
 * Throws ForbiddenException unless every account id belongs to `userId`.
 * Defense in depth on top of the RLS policies on transactions.
 */
export async function assertAccountsOwned(
  supabase: SupabaseClient,
  accountIds: string[],
  userId: string,
): Promise<void> {
  const ids = [...new Set(accountIds)];
  if (ids.length === 0) return;

  const { data, error } = await supabase
    .from("user_accounts")
    .select("id")
    .in("id", ids)
    .eq("user_id", userId);

  if (error) throw error;

  const owned = new Set((data ?? []).map((a: { id: string }) => a.id));
  if (ids.some((id) => !owned.has(id))) {
    throw new ForbiddenException("Conta não encontrada ou sem permissão");
  }
}

async function fetchByFitIds(
  supabase: SupabaseClient,
  accountIds: string[],
  fitIds: string[],
): Promise<ExistingRow[]> {
  const rows: ExistingRow[] = [];
  for (const part of chunk(fitIds, IN_CHUNK)) {
    const { data, error } = await supabase
      .from("transactions")
      .select("account_id, fit_id, transacted_at, amount, name")
      .in("account_id", accountIds)
      .in("fit_id", part);
    if (error) throw error;
    rows.push(...((data ?? []) as ExistingRow[]));
  }
  return rows;
}

async function fetchInRange(
  supabase: SupabaseClient,
  accountIds: string[],
  from: string,
  to: string,
): Promise<ExistingRow[]> {
  const rows: ExistingRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("transactions")
      .select("account_id, fit_id, transacted_at, amount, name")
      .in("account_id", accountIds)
      .is("deactivated_at", null)
      .gte("transacted_at", from)
      .lte("transacted_at", to)
      .order("id")
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as ExistingRow[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

/**
 * Returns, for each candidate (same order), whether it is a duplicate of an
 * existing transaction or of an earlier row with the same FITID in this batch.
 * Reads through the caller's RLS-scoped client, so it only sees the user's
 * own transactions.
 */
export async function findDuplicates(
  supabase: SupabaseClient,
  candidates: ImportCandidate[],
): Promise<boolean[]> {
  if (candidates.length === 0) return [];

  const accountIds = [...new Set(candidates.map((c) => c.account_id))];
  const withFit = candidates.filter((c) => c.fit_id);
  const withoutFit = candidates.filter((c) => !c.fit_id);

  const existingFit = new Set<string>();
  if (withFit.length > 0) {
    const fitIds = [...new Set(withFit.map((c) => c.fit_id as string))];
    for (const row of await fetchByFitIds(supabase, accountIds, fitIds)) {
      if (row.fit_id) existingFit.add(fitIdKey(row.account_id, row.fit_id));
    }
  }

  const existingLegacy = new Set<string>();
  if (withoutFit.length > 0) {
    const instants = withoutFit
      .map((c) => Date.parse(c.transacted_at))
      .filter((n) => !Number.isNaN(n));
    if (instants.length > 0) {
      const from = new Date(Math.min(...instants)).toISOString();
      const to = new Date(Math.max(...instants)).toISOString();
      for (const row of await fetchInRange(supabase, accountIds, from, to)) {
        existingLegacy.add(
          legacyKey(row.account_id, row.transacted_at, row.amount, row.name),
        );
      }
    }
  }

  const seenFit = new Set<string>();
  return candidates.map((c) => {
    if (c.fit_id) {
      const key = fitIdKey(c.account_id, c.fit_id);
      if (existingFit.has(key) || seenFit.has(key)) return true;
      seenFit.add(key);
      return false;
    }
    return existingLegacy.has(
      legacyKey(c.account_id, c.transacted_at, c.amount, c.name),
    );
  });
}
