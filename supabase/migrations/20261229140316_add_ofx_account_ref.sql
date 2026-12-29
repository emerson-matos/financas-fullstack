-- Expand: lets the OFX import remember which account a statement belongs to.
--
-- ofx_account_ref is a SHA-256 hash of the user id, the statement type, the
-- bank code, the branch and the account number read from an OFX file. The
-- app compares hashes only, so the number itself is not stored. The hash is
-- pseudonymised, not secret: account numbers have few possible values.
--
-- Nullable, no default: the code on main never reads or writes it.

ALTER TABLE thc.user_accounts
  ADD COLUMN ofx_account_ref text;

COMMENT ON COLUMN thc.user_accounts.ofx_account_ref IS
  'Hash that links OFX statements to this account (see lib/ofx-account-ref.ts). Set by the import after the user picks the account.';

-- One active account per statement: picking another account moves the ref.
CREATE UNIQUE INDEX uk_user_accounts_active_ofx_ref
  ON thc.user_accounts (user_id, ofx_account_ref)
  WHERE ofx_account_ref IS NOT NULL AND deactivated_at IS NULL;
