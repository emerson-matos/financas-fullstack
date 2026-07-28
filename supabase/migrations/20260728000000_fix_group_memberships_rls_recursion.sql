-- Fix: "infinite recursion detected in policy for relation group_memberships"
--
-- The "Memberships Select" policy (added in 20260331000002) referenced
-- group_memberships from within its own USING clause. Postgres re-evaluates
-- the same RLS policy for every row scanned by that inner subquery, which
-- recurses forever. Move the membership check into a SECURITY DEFINER
-- function: it runs as the function owner (which owns the table and is not
-- subject to RLS), so the lookup no longer re-triggers the policy.
SET search_path TO thc, public;

CREATE OR REPLACE FUNCTION thc.is_active_group_member(p_group_id UUID, p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = thc, public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM thc.group_memberships
        WHERE group_id = p_group_id
          AND user_id = p_user_id
          AND deactivated_at IS NULL
    );
$$;

DROP POLICY IF EXISTS "Memberships Select" ON group_memberships;
CREATE POLICY "Memberships Select" ON group_memberships FOR SELECT TO authenticated
    USING (
        deactivated_at IS NULL
        AND (
            user_id = auth.uid()
            OR thc.is_active_group_member(group_id)
        )
    );
