-- Perf: thc.is_active_group_member() (added in 20260728000000) is now called
-- on every group_memberships row check, and transitively by group_invites,
-- split_proposals, and member_debts policies that look up membership. Add a
-- covering partial index matching that lookup instead of relying on the two
-- separate single-column indexes.
SET search_path TO thc, public;

CREATE INDEX IF NOT EXISTS idx_group_memberships_group_user_active
    ON group_memberships (group_id, user_id)
    WHERE deactivated_at IS NULL;
