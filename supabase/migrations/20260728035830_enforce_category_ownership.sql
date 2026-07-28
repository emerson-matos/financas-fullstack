-- Fix: transactions.category_id, recurring_templates.category_id and
-- budget_items.category_id are FKs to categories(id) with no check that the
-- category actually belongs to the same user (or is a shared system
-- category, user_id IS NULL). A user who guesses another user's category
-- UUID could tag their own transaction/template/budget item with it.
-- categories RLS still hides that other user's category name from them, so
-- this isn't a data leak, but it's a data-integrity gap worth closing —
-- also relevant because create_budget_with_items/update_budget_with_items
-- (20241214000000_initial_schema.sql) are SECURITY DEFINER and insert
-- budget_items straight from caller-supplied JSONB, bypassing RLS entirely,
-- so today nothing at all validates category_id there.
--
-- Enforced with BEFORE INSERT/UPDATE triggers rather than a CHECK
-- constraint so that: (a) it only re-validates a row when category_id is
-- actually being set/changed, never on unrelated edits to old rows, and
-- (b) it isn't blocked by data that predates this migration the way adding
-- a CHECK constraint with validation would be.
SET search_path TO thc, public;

CREATE OR REPLACE FUNCTION thc.category_is_usable_by(p_category_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = thc, public
AS $$
    SELECT COALESCE(
        (SELECT user_id IS NULL OR user_id = p_user_id FROM thc.categories WHERE id = p_category_id),
        TRUE
    );
$$;

-- transactions: ownership derives from the account being posted to
CREATE OR REPLACE FUNCTION thc.enforce_transaction_category_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = thc, public
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    IF NEW.category_id IS NULL THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' AND NEW.category_id IS NOT DISTINCT FROM OLD.category_id THEN
        RETURN NEW;
    END IF;

    SELECT user_id INTO v_user_id FROM thc.user_accounts WHERE id = NEW.account_id;

    IF NOT thc.category_is_usable_by(NEW.category_id, v_user_id) THEN
        RAISE EXCEPTION 'category_id must be a system category or belong to the account owner';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_transaction_category_ownership ON transactions;
CREATE TRIGGER enforce_transaction_category_ownership
    BEFORE INSERT OR UPDATE ON transactions
    FOR EACH ROW EXECUTE FUNCTION thc.enforce_transaction_category_ownership();

-- recurring_templates: has its own user_id column directly
CREATE OR REPLACE FUNCTION thc.enforce_recurring_template_category_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = thc, public
AS $$
BEGIN
    IF NEW.category_id IS NULL THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' AND NEW.category_id IS NOT DISTINCT FROM OLD.category_id THEN
        RETURN NEW;
    END IF;

    IF NOT thc.category_is_usable_by(NEW.category_id, NEW.user_id) THEN
        RAISE EXCEPTION 'category_id must be a system category or belong to the template owner';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_recurring_template_category_ownership ON recurring_templates;
CREATE TRIGGER enforce_recurring_template_category_ownership
    BEFORE INSERT OR UPDATE ON recurring_templates
    FOR EACH ROW EXECUTE FUNCTION thc.enforce_recurring_template_category_ownership();

-- budget_items: ownership derives from the parent budget
CREATE OR REPLACE FUNCTION thc.enforce_budget_item_category_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = thc, public
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.category_id IS NOT DISTINCT FROM OLD.category_id THEN
        RETURN NEW;
    END IF;

    SELECT user_id INTO v_user_id FROM thc.budgets WHERE id = NEW.budget_id;

    IF NOT thc.category_is_usable_by(NEW.category_id, v_user_id) THEN
        RAISE EXCEPTION 'category_id must be a system category or belong to the budget owner';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_budget_item_category_ownership ON budget_items;
CREATE TRIGGER enforce_budget_item_category_ownership
    BEFORE INSERT OR UPDATE ON budget_items
    FOR EACH ROW EXECUTE FUNCTION thc.enforce_budget_item_category_ownership();
