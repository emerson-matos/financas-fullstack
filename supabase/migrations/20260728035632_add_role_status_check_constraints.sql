-- Fix: split_proposals.status and member_debts.status have CHECK
-- constraints, but group_memberships.user_role, group_invites.role and
-- group_invites.status don't, even though every RLS policy and API route
-- gates admin access on an exact string match (user_role = 'admin').
-- group_invites.role in particular is written straight from request body
-- (`body.role || "member"` in app/api/groups/[id]/invites/route.ts) with no
-- validation anywhere. A typo'd/garbage value can't escalate privilege
-- (the comparison just fails closed), but it silently locks a row out of
-- every admin check with nothing catching it at write time.
--
-- Confirmed exhaustively against every write site in app/api:
--   user_role: 'admin' | 'member'    (groups/route.ts, group-memberships,
--                                      invites/[id]/accept/route.ts)
--   group_invites.role: 'admin' | 'member' (groups/[id]/invites/route.ts)
--   group_invites.status: 'pending' | 'accepted' | 'expired'
--                                      (groups/[id]/invites/route.ts,
--                                       invites/[id]/accept/route.ts)
--
-- Added NOT VALID: this is a live production database and existing rows
-- have not been audited against these constraints. NOT VALID makes the
-- constraint apply immediately to all new inserts/updates (closing the gap
-- going forward) without scanning/locking on existing data. Once the data
-- has been spot-checked, a follow-up migration can run
-- `VALIDATE CONSTRAINT` (a concurrent-friendly, non-blocking scan) to
-- confirm historical rows also comply.
SET search_path TO thc, public;

ALTER TABLE group_memberships
    ADD CONSTRAINT chk_group_memberships_user_role CHECK (user_role IN ('admin', 'member')) NOT VALID;

ALTER TABLE group_invites
    ADD CONSTRAINT chk_group_invites_role CHECK (role IN ('admin', 'member')) NOT VALID;

ALTER TABLE group_invites
    ADD CONSTRAINT chk_group_invites_status CHECK (status IN ('pending', 'accepted', 'expired')) NOT VALID;
