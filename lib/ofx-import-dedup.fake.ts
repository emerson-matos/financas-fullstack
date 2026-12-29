/**
 * Test-only in-memory stand-in for the Supabase query builder, covering just
 * the calls the OFX import code makes. Rows in `tables` are what the caller's
 * RLS-scoped client can see. `upsert(..., { onConflict: "account_id,fit_id",
 * ignoreDuplicates: true })` mimics ON CONFLICT DO NOTHING on the unique
 * index (account_id, fit_id): NULL fit_ids never conflict.
 * `update(values)` changes every row the filters match.
 */

type Row = Record<string, unknown>;
type Filter = (row: Row) => boolean;

function compare(a: unknown, b: unknown): number {
  if (typeof a === "string" && typeof b === "string") {
    const da = Date.parse(a);
    const db = Date.parse(b);
    if (!Number.isNaN(da) && !Number.isNaN(db)) return da - db;
    return a < b ? -1 : a > b ? 1 : 0;
  }
  return Number(a) - Number(b);
}

export interface FakeSupabase {
  from: (table: string) => FakeQuery;
  /** Rows passed to every upsert call, per table. */
  upserts: Record<string, Row[][]>;
  tables: Record<string, Row[]>;
}

export class FakeQuery implements PromiseLike<{
  data: Row[] | null;
  error: null;
}> {
  private filters: Filter[] = [];
  private window?: [number, number];
  private pendingUpsert?: { rows: Row[]; conflictKeys?: string[] };
  private pendingUpdate?: Row;

  constructor(
    private readonly db: FakeSupabase,
    private readonly table: string,
  ) {}

  select() {
    return this;
  }
  order() {
    return this;
  }
  in(column: string, values: unknown[]) {
    this.filters.push((r) => values.includes(r[column]));
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push((r) => r[column] === value);
    return this;
  }
  neq(column: string, value: unknown) {
    this.filters.push((r) => r[column] !== value);
    return this;
  }
  is(column: string, value: null) {
    this.filters.push((r) => (r[column] ?? null) === value);
    return this;
  }
  gte(column: string, value: unknown) {
    this.filters.push((r) => compare(r[column], value) >= 0);
    return this;
  }
  lte(column: string, value: unknown) {
    this.filters.push((r) => compare(r[column], value) <= 0);
    return this;
  }
  range(from: number, to: number) {
    this.window = [from, to];
    return this;
  }
  upsert(rows: Row[], opts?: { onConflict?: string }) {
    (this.db.upserts[this.table] ??= []).push(rows);
    this.pendingUpsert = {
      rows,
      conflictKeys: opts?.onConflict?.split(","),
    };
    return this;
  }

  update(values: Row) {
    this.pendingUpdate = values;
    return this;
  }

  private run(): Row[] {
    const stored = (this.db.tables[this.table] ??= []);
    if (this.pendingUpdate) {
      const changed = stored.filter((r) => this.filters.every((f) => f(r)));
      for (const row of changed) Object.assign(row, this.pendingUpdate);
      return changed;
    }
    if (this.pendingUpsert) {
      const { rows, conflictKeys } = this.pendingUpsert;
      const inserted: Row[] = [];
      for (const row of rows) {
        const conflicts =
          conflictKeys &&
          conflictKeys.every((k) => row[k] != null) &&
          stored.some((s) => conflictKeys.every((k) => s[k] === row[k]));
        if (conflicts) continue;
        const created = { id: `tx-${stored.length + 1}`, ...row };
        stored.push(created);
        inserted.push(created);
      }
      return inserted;
    }
    const matched = stored.filter((r) => this.filters.every((f) => f(r)));
    return this.window
      ? matched.slice(this.window[0], this.window[1] + 1)
      : matched;
  }

  then<T1 = { data: Row[] | null; error: null }, T2 = never>(
    onfulfilled?:
      | ((value: { data: Row[] | null; error: null }) => T1 | PromiseLike<T1>)
      | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve({ data: this.run(), error: null }).then(
      onfulfilled,
      onrejected,
    );
  }
}

export function createFakeSupabase(tables: Record<string, Row[]> = {}) {
  const db: FakeSupabase = {
    tables,
    upserts: {},
    from: (table: string) => new FakeQuery(db, table),
  };
  return db;
}
