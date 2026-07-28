-- Fix: group_memberships has never had an UPDATE policy, so
-- PUT /api/group-memberships/[id] (app/api/group-memberships/[[...id]]/route.ts)
-- has always failed under RLS (default-deny for a command with no policy) —
-- that route also has no app-layer authorization check at all, unlike
-- groups/[id]/route.ts's requireGroupAdmin.
--
-- Rather than leave a broken-but-safe route in place, add the missing
-- policy the same way the analogous gaps were closed for member_debts
-- (20260728000004), app_groups (20260728000005) and transaction_splits
-- (20260728000006): scope writes to group admins only, and lock the columns
-- a membership row shouldn't let even an admin repurpose (group_id, user_id,
-- created_by, created_at) with a trigger, mirroring the group_invites fix in
-- 20260728000003. Without the trigger, "admin can manage members" would
-- also mean "admin can hijack a row to represent a different user/group".
SET search_path TO thc, public;

CREATE OR REPLACE FUNCTION thc.is_active_group_admin(p_group_id UUID, p_user_id UUID DEFAULT auth.uid())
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
          AND user_role = 'admin'
          AND deactivated_at IS NULL
    );
$$;

CREATE OR REPLACE FUNCTION thc.enforce_group_membership_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = thc, public
AS $$
BEGIN
    IF NEW.group_id IS DISTINCT FROM OLD.group_id
        OR NEW.user_id IS DISTINCT FROM OLD.user_id
        OR NEW.created_by IS DISTINCT FROM OLD.created_by
        OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'group_id, user_id, created_by and created_at cannot be changed';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_group_membership_update ON group_memberships;
CREATE TRIGGER enforce_group_membership_update
    BEFORE UPDATE ON group_memberships
    FOR EACH ROW EXECUTE FUNCTION thc.enforce_group_membership_update();

DROP POLICY IF EXISTS "Memberships Update" ON group_memberships;
CREATE POLICY "Memberships Update" ON group_memberships FOR UPDATE TO authenticated
    USING (thc.is_active_group_admin(group_id))
    WITH CHECK (thc.is_active_group_admin(group_id));
