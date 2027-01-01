-- Expand: lets the OFX import tell apart rows that share one FITID.
--
-- Some banks reuse a transaction's FITID for related rows (installments,
-- fees, discounts and refunds of the same purchase, even across months), so
-- (account_id, fit_id) alone drops valid rows. fit_detail identifies a row
-- within its FITID by its posting day, amount and description as imported.
--
-- This migration only adds and fills the column and a new unique index. The
-- old index unique_transaction_fit_id_idx (account_id, fit_id) stays, so the
-- code on main behaves exactly as before. A later PR moves the import to the
-- new key, and a last migration drops the old index.

SET search_path TO thc, public;
-- Don't queue behind a long query while holding the table lock.
SET lock_timeout = '5s';

-- 1. The column.
ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS fit_detail text;

COMMENT ON COLUMN transactions.fit_detail IS
  'md5 of "posting day in America/Sao_Paulo (YYYY-MM-DD)|amount|description" at import; with fit_id, identifies an imported row (see thc.transaction_fit_detail).';

-- 2. One definition of the value, shared by the backfill and the trigger.
-- The app's duplicate pre-check must compute the same string.
CREATE OR REPLACE FUNCTION thc.transaction_fit_detail(
  p_transacted_at timestamptz,
  p_amount numeric,
  p_description text
)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = thc, public
AS $$
  SELECT md5(
    to_char((p_transacted_at AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD')
    || '|' || round(p_amount, 2)::text
    || '|' || coalesce(p_description, '')
  );
$$;

-- 3. Fill it in on insert, for every row that comes with a FITID. Set once:
-- later edits to the row don't change how it was imported.
CREATE OR REPLACE FUNCTION thc.set_transaction_fit_detail()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = thc, public
AS $$
BEGIN
  IF NEW.fit_id IS NOT NULL AND NEW.fit_detail IS NULL THEN
    NEW.fit_detail := thc.transaction_fit_detail(
      NEW.transacted_at, NEW.amount, NEW.description
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_transaction_fit_detail ON transactions;
CREATE TRIGGER set_transaction_fit_detail
  BEFORE INSERT ON transactions
  FOR EACH ROW EXECUTE FUNCTION thc.set_transaction_fit_detail();

-- 4. Backfill existing imported rows on credit card accounts only. Other
-- accounts' FITID rows keep fit_detail NULL, and the import keeps matching
-- them by (account_id, fit_id) alone, as today. updated_at is left as is:
-- nothing visible changes.
ALTER TABLE transactions DISABLE TRIGGER update_transactions_updated_at;

UPDATE transactions t
SET fit_detail = thc.transaction_fit_detail(t.transacted_at, t.amount, t.description)
FROM user_accounts a
WHERE a.id = t.account_id
  AND a.kind = 'CREDIT_CARD'
  AND t.fit_id IS NOT NULL
  AND t.fit_detail IS NULL;

ALTER TABLE transactions ENABLE TRIGGER update_transactions_updated_at;

-- 5. The new key. NULL fit_detail never conflicts, like NULL fit_id today.
CREATE UNIQUE INDEX IF NOT EXISTS uk_transactions_fit_detail
  ON transactions (account_id, fit_id, fit_detail);
