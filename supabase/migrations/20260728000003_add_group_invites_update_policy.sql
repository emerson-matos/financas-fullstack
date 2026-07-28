-- Fix: group_invites has no UPDATE policy, so the "mark as accepted" and
-- "mark as expired" updates in app/api/invites/[id]/accept/route.ts silently
-- affect zero rows under RLS (default-deny for a command with no policy).
-- Invite status never actually transitions, so GET /api/invites/mine keeps
-- showing accepted/expired invites as "pending" forever, and a used token
-- can be replayed indefinitely.
--
-- A plain "email = auth.email()" USING clause would let the invite
-- recipient rewrite the invite's own role/group_id/email before accepting
-- it, escalating past whatever the inviting admin actually granted. Lock
-- every column except `status` (and updated_at) with a trigger so the
-- recipient can only flip pending -> accepted/expired; group admins retain
-- full control.
SET search_path TO thc, public;

CREATE OR REPLACE FUNCTION thc.enforce_group_invite_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = thc, public
AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM thc.group_memberships
        WHERE group_id = OLD.group_id
          AND user_id = auth.uid()
          AND user_role = 'admin'
          AND deactivated_at IS NULL
    ) THEN
        RETURN NEW;
    END IF;

    IF NEW.email IS DISTINCT FROM OLD.email
        OR NEW.role IS DISTINCT FROM OLD.role
        OR NEW.group_id IS DISTINCT FROM OLD.group_id
        OR NEW.token IS DISTINCT FROM OLD.token
        OR NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
        RAISE EXCEPTION 'Only status can be changed by the invite recipient';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_group_invite_update ON group_invites;
CREATE TRIGGER enforce_group_invite_update
    BEFORE UPDATE ON group_invites
    FOR EACH ROW EXECUTE FUNCTION thc.enforce_group_invite_update();

DROP POLICY IF EXISTS "Group Invites Update" ON group_invites;
CREATE POLICY "Group Invites Update" ON group_invites FOR UPDATE TO authenticated
    USING (
        email = auth.email()
        OR EXISTS (
            SELECT 1 FROM thc.group_memberships
            WHERE group_id = group_invites.group_id
              AND user_id = auth.uid()
              AND user_role = 'admin'
              AND deactivated_at IS NULL
        )
    );
