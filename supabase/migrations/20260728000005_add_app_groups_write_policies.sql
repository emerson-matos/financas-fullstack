-- Fix: app_groups only ever had a SELECT policy. With RLS enabled and no
-- INSERT/UPDATE/DELETE policy, every write on app_groups is denied
-- regardless of the app-layer checks in app/api/groups/route.ts (create)
-- and app/api/groups/[id]/route.ts (requireGroupAdmin gates PUT/PATCH/
-- DELETE) — all of them run on the session-scoped client, so creating,
-- editing, or deleting a group has always failed with an RLS violation.
SET search_path TO thc, public;

CREATE POLICY "Groups Insert" ON app_groups FOR INSERT TO authenticated
    WITH CHECK (created_by = auth.uid());

CREATE POLICY "Groups Update" ON app_groups FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM thc.group_memberships
            WHERE group_id = app_groups.id
              AND user_id = auth.uid()
              AND user_role = 'admin'
              AND deactivated_at IS NULL
        )
    );

CREATE POLICY "Groups Delete" ON app_groups FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM thc.group_memberships
            WHERE group_id = app_groups.id
              AND user_id = auth.uid()
              AND user_role = 'admin'
              AND deactivated_at IS NULL
        )
    );
