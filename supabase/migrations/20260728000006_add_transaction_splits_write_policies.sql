-- Fix: transaction_splits only had Select and Insert policies. With RLS
-- enabled and no Update/Delete policy, PUT and DELETE on
-- /api/transaction-splits/[id] (app/api/transaction-splits/[[...id]]/route.ts)
-- have always failed with an RLS violation, even for the owning user.
-- Mirror the ownership check already used by "Splits Select"/"Splits Insert".
SET search_path TO thc, public;

CREATE POLICY "Splits Update" ON transaction_splits FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM thc.transactions t
            JOIN thc.user_accounts ua ON t.account_id = ua.id
            WHERE t.id = transaction_splits.transaction_id
              AND ua.user_id = auth.uid()
              AND t.deactivated_at IS NULL
              AND ua.deactivated_at IS NULL
        )
    );

CREATE POLICY "Splits Delete" ON transaction_splits FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM thc.transactions t
            JOIN thc.user_accounts ua ON t.account_id = ua.id
            WHERE t.id = transaction_splits.transaction_id
              AND ua.user_id = auth.uid()
              AND t.deactivated_at IS NULL
              AND ua.deactivated_at IS NULL
        )
    );
