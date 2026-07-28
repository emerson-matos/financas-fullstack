-- Fix: GET /api/groups/[id]/transactions (app/api/groups/[id]/transactions/route.ts)
-- authorizes the caller at the app layer (must be a member of the group)
-- and then queries `transactions` filtered by group_id using the
-- session-scoped client. But the only SELECT policy on transactions
-- ("Transactions Select", 20241214000000_initial_schema.sql) requires the
-- caller to own the transaction's account. Every other member of the group
-- — i.e. everyone except whoever logged the shared expense — gets an empty
-- result set under RLS. The "view group transactions to split" feature has
-- therefore never worked for anyone but the payer.
--
-- Add a second permissive SELECT policy (permissive policies for the same
-- command are OR'd together, so this only adds visibility, it doesn't
-- narrow the existing owner-only policy) granting group members read access
-- to transactions that have been shared with their group.
SET search_path TO thc, public;

CREATE POLICY "Transactions Select Group" ON transactions FOR SELECT TO authenticated
    USING (
        deactivated_at IS NULL
        AND group_id IS NOT NULL
        AND thc.is_active_group_member(group_id)
    );
