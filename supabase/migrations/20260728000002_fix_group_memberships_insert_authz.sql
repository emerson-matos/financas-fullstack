-- Fix: "Memberships Insert" only checked `user_id = auth.uid()`, with no
-- constraint on group_id or user_role. Any authenticated user could POST
-- /api/group-memberships with an arbitrary group_id and user_role: 'admin'
-- to self-join ANY group as admin, bypassing the invite system entirely
-- (see app/api/invites/[id]/accept/route.ts for the intended join flow).
--
-- There are exactly two legitimate ways a row should be self-inserted:
--   1. Bootstrapping: the creator of a brand-new group becomes its first
--      admin member (app/api/groups/route.ts, right after creating the
--      group in app_groups).
--   2. Accepting a pending, unexpired invite addressed to the caller's
--      account email, joining with the role the invite specifies
--      (app/api/invites/[id]/accept/route.ts).
SET search_path TO thc, public;

-- SECURITY DEFINER: app_groups' own SELECT policy requires an existing
-- group_memberships row to see a group, which doesn't exist yet during
-- bootstrap. This function checks ownership bypassing RLS to break that
-- chicken-and-egg problem, the same way is_active_group_member() does for
-- the "Memberships Select" policy.
CREATE OR REPLACE FUNCTION thc.is_group_creator(p_group_id UUID, p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = thc, public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM thc.app_groups
        WHERE id = p_group_id
          AND created_by = p_user_id
    );
$$;

DROP POLICY IF EXISTS "Memberships Insert" ON group_memberships;
CREATE POLICY "Memberships Insert" ON group_memberships FOR INSERT TO authenticated
    WITH CHECK (
        user_id = auth.uid()
        AND (
            (user_role = 'admin' AND thc.is_group_creator(group_id))
            OR EXISTS (
                SELECT 1 FROM thc.group_invites
                WHERE group_invites.group_id = group_memberships.group_id
                  AND group_invites.status = 'pending'
                  AND group_invites.expires_at > NOW()
                  AND group_invites.role = group_memberships.user_role
                  AND group_invites.email = auth.email()
            )
        )
    );
