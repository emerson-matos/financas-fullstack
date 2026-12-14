-- Fix: DELETE /api/budgets/:id returned 500 for any budget that had items.
--
-- budget_items.budget_id was declared inline in 20241214000000_initial_schema.sql
-- as `REFERENCES budgets(id)` with no ON DELETE action, so Postgres created
-- the constraint `budget_items_budget_id_fkey` (name confirmed in
-- lib/supabase/types.ts) with the default NO ACTION, and hard-deleting a
-- budget that still had items raised a foreign_key_violation (23503).
--
-- Budget items have no meaning without their budget (the delete dialog
-- already tells the user the category allocations are removed with it), so
-- the FK now cascades. The referential action runs as a system action, so it
-- is not blocked by the budget_items RLS policies; the budgets DELETE policy
-- (user_id = auth.uid()) still decides who can delete the parent row.
--
-- budget_items is the only table with an FK to budgets.
--
-- The constraint keeps its name. DROP and ADD are in one ALTER TABLE, so the
-- table is never left without the FK. Every existing row already satisfies
-- it (the old constraint enforced the same reference), so validation cannot
-- fail.
SET search_path TO thc, public;

ALTER TABLE thc.budget_items
    DROP CONSTRAINT budget_items_budget_id_fkey,
    ADD CONSTRAINT budget_items_budget_id_fkey
        FOREIGN KEY (budget_id) REFERENCES thc.budgets(id) ON DELETE CASCADE;
