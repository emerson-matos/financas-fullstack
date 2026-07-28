-- Fix: member_debts has Select and Update policies but no Insert policy.
-- app/api/proposals/[id]/approve/route.ts inserts member_debts rows using
-- the session-scoped client (not a service-role client), so with RLS
-- enabled and no INSERT policy, every approval that actually has splits
-- fails with an RLS violation (42501) — the core "approve a split
-- proposal" feature is broken.
--
-- Mirror the admin check already used by "Member Debts Select"/"Update":
-- only an admin of the proposal's group may create debts for it.
SET search_path TO thc, public;

CREATE POLICY "Member Debts Insert" ON member_debts FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM thc.split_proposals p
            JOIN thc.group_memberships gm ON gm.group_id = p.group_id
            WHERE p.id = member_debts.proposal_id
              AND gm.user_id = auth.uid()
              AND gm.user_role = 'admin'
              AND gm.deactivated_at IS NULL
        )
    );
