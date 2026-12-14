-- Fix: budget_items_with_spent compared transactions.transacted_at
-- (TIMESTAMPTZ) against budgets.start_date / end_date (DATE) with
-- `BETWEEN b.start_date AND b.end_date`. The DATEs are implicitly cast to
-- midnight UTC, so for a São Paulo user (UTC-3) a budget running
-- 2026-12-01..2026-12-31:
--   * counted transactions from 2026-11-30 21:00 local (previous month), and
--   * excluded everything after 2026-12-30 21:00 local, i.e. almost the
--     whole last day of the budget.
--
-- Use half-open, timezone-aware bounds instead:
--   [start_date 00:00 local, (end_date + 1) 00:00 local)
-- so the budget covers both its first and last calendar days in full and
-- nothing outside them.
--
-- The timezone is hardcoded to 'America/Sao_Paulo' because the schema does
-- not store a per-user timezone (neither user_preferences nor user_profiles
-- has one) and all users are in Brazil (UTC-3, no DST). If a per-user
-- timezone is added later, replace the literal with a lookup on b.user_id.
--
-- Columns, column order and types are unchanged, so CREATE OR REPLACE VIEW
-- is used; it preserves the existing grants. security_invoker stays on so
-- RLS on budgets/budget_items/transactions/transaction_splits still applies
-- to the querying user.
SET search_path TO thc, public;

CREATE OR REPLACE VIEW budget_items_with_spent WITH (security_invoker = on) AS
WITH tx_amounts AS (
    SELECT t.category_id, t.amount, t.transacted_at FROM transactions t
    WHERE NOT EXISTS (SELECT 1 FROM transaction_splits ts WHERE ts.transaction_id = t.id)
    UNION ALL
    SELECT ts.category_id, ts.amount, t.transacted_at FROM transaction_splits ts JOIN transactions t ON t.id = ts.transaction_id
)
SELECT bi.id, bi.budget_id, bi.category_id, bi.amount AS planned,
    COALESCE(SUM(tx.amount) FILTER (
        WHERE tx.transacted_at >= (b.start_date::timestamp AT TIME ZONE 'America/Sao_Paulo')
          AND tx.transacted_at <  ((b.end_date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
    ), 0) AS spent
FROM budget_items bi
JOIN budgets b ON b.id = bi.budget_id
LEFT JOIN tx_amounts tx ON tx.category_id = bi.category_id
GROUP BY bi.id, bi.budget_id, bi.category_id, bi.amount;
