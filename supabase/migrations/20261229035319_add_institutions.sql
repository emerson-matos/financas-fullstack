-- Institutions: several accounts and cards per bank, grouped by institution.
--
-- Expand-only (AGENTS.md section 5): the code on main keeps working.
--  * New table thc.institutions, same shape as categories: rows with
--    user_id IS NULL are the shared catalog, rows with user_id are a user's own.
--  * New nullable column user_accounts.institution_id; existing rows get it
--    from their name where exactly one catalog bank matches.
--  * The name rule is widened: UNIQUE (user_id, identification) on every row
--    becomes unique per (user, institution, type, name ignoring case and
--    edge spaces), among active accounts only. A checking account and a card
--    can now share a name, and a deactivated account frees its name.
--  * user_accounts_with_balance gets institution_id as its last column.
SET search_path TO thc, public;

-- 1. Catalog -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS thc.institutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
    short_name TEXT CHECK (short_name IS NULL OR length(btrim(short_name)) BETWEEN 1 AND 30),
    -- COMPE bank code as 3 digits ('260', '033'); what OFX sends in BANKID/FID.
    code TEXT CHECK (code ~ '^[0-9]{3}$'),
    -- Lower-case words that identify the bank in an account name.
    aliases TEXT[] NOT NULL DEFAULT '{}',
    color TEXT CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
    logo_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE thc.institutions IS
    'Banks and other institutions. user_id NULL = shared catalog; otherwise owned by that user.';
COMMENT ON COLUMN thc.institutions.code IS
    'COMPE bank code, 3 digits (e.g. 260 Nubank, 033 Santander); matches OFX BANKID/FID after zero-padding.';
COMMENT ON COLUMN thc.institutions.aliases IS
    'Lower-case words that identify the institution in an account name (used for the initial backfill).';

CREATE UNIQUE INDEX IF NOT EXISTS uk_institutions_owner_name
    ON thc.institutions (COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)));
CREATE UNIQUE INDEX IF NOT EXISTS uk_institutions_system_code
    ON thc.institutions (code) WHERE user_id IS NULL AND code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_institutions_user_id ON thc.institutions (user_id);

DROP TRIGGER IF EXISTS update_institutions_updated_at ON thc.institutions;
CREATE TRIGGER update_institutions_updated_at
    BEFORE UPDATE ON thc.institutions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE thc.institutions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Institutions Select" ON thc.institutions;
CREATE POLICY "Institutions Select" ON thc.institutions FOR SELECT TO authenticated
    USING (user_id IS NULL OR user_id = auth.uid());
DROP POLICY IF EXISTS "Institutions Insert" ON thc.institutions;
CREATE POLICY "Institutions Insert" ON thc.institutions FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "Institutions Update" ON thc.institutions;
CREATE POLICY "Institutions Update" ON thc.institutions FOR UPDATE TO authenticated
    USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "Institutions Delete" ON thc.institutions;
CREATE POLICY "Institutions Delete" ON thc.institutions FOR DELETE TO authenticated
    USING (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON thc.institutions TO authenticated;

INSERT INTO thc.institutions (name, short_name, code, aliases, color) VALUES
    ('Nubank', 'Nubank', '260', ARRAY['nubank','nu'], '#820AD1'),
    ('Itaú Unibanco', 'Itaú', '341', ARRAY['itaú','itau'], '#EC7000'),
    ('Bradesco', 'Bradesco', '237', ARRAY['bradesco'], '#CC092F'),
    ('Santander', 'Santander', '033', ARRAY['santander'], '#EC0000'),
    ('Banco do Brasil', 'BB', '001', ARRAY['bb','banco do brasil'], '#FCFC30'),
    ('Caixa Econômica Federal', 'Caixa', '104', ARRAY['caixa','cef'], '#005CA9'),
    ('Banco Inter', 'Inter', '077', ARRAY['inter','banco inter'], '#FF7A00'),
    ('C6 Bank', 'C6', '336', ARRAY['c6','c6 bank'], '#242424'),
    ('BTG Pactual', 'BTG', '208', ARRAY['btg'], '#0A2B5C'),
    ('XP Investimentos', 'XP', '102', ARRAY['xp'], '#000000'),
    ('PicPay', 'PicPay', '380', ARRAY['picpay'], '#21C25E'),
    ('Mercado Pago', 'Mercado Pago', '323', ARRAY['mercado pago','mercadopago'], '#00B1EA'),
    ('PagBank', 'PagBank', '290', ARRAY['pagbank','pagseguro'], '#1BB99A'),
    ('Sicoob', 'Sicoob', '756', ARRAY['sicoob'], '#003641'),
    ('Sicredi', 'Sicredi', '748', ARRAY['sicredi'], '#3FA110'),
    ('Banrisul', 'Banrisul', '041', ARRAY['banrisul'], '#0066B3')
ON CONFLICT DO NOTHING;

-- 2. Link accounts to an institution ----------------------------------------
ALTER TABLE thc.user_accounts
    ADD COLUMN IF NOT EXISTS institution_id UUID REFERENCES thc.institutions(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_user_accounts_institution_id ON thc.user_accounts (institution_id);
COMMENT ON COLUMN thc.user_accounts.institution_id IS
    'Bank or institution this account or card belongs to; several accounts and cards can share one.';

CREATE OR REPLACE FUNCTION thc.institution_is_usable_by(p_institution_id UUID, p_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE SET search_path = thc, public AS $$
    SELECT COALESCE(
        (SELECT user_id IS NULL OR user_id = p_user_id FROM thc.institutions WHERE id = p_institution_id),
        TRUE
    );
$$;

CREATE OR REPLACE FUNCTION thc.enforce_account_institution_ownership()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = thc, public AS $$
BEGIN
    IF NEW.institution_id IS NULL THEN RETURN NEW; END IF;
    IF TG_OP = 'UPDATE' AND NEW.institution_id IS NOT DISTINCT FROM OLD.institution_id THEN RETURN NEW; END IF;
    IF NOT thc.institution_is_usable_by(NEW.institution_id, NEW.user_id) THEN
        RAISE EXCEPTION 'institution_id must be a system institution or belong to the account owner';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_account_institution_ownership ON thc.user_accounts;
CREATE TRIGGER enforce_account_institution_ownership
    BEFORE INSERT OR UPDATE ON thc.user_accounts
    FOR EACH ROW EXECUTE FUNCTION thc.enforce_account_institution_ownership();

-- 3. Backfill from the account name, only where exactly one bank matches -----
WITH matches AS (
    SELECT ua.id AS account_id, i.id AS institution_id,
           count(*) OVER (PARTITION BY ua.id) AS n
    FROM thc.user_accounts ua
    JOIN thc.institutions i
      ON i.user_id IS NULL
     AND lower(ua.identification) ~ ('\m(' || array_to_string(i.aliases, '|') || ')\M')
    WHERE ua.institution_id IS NULL
      -- "caixa" is also a cash box: never link a CASH account to Caixa.
      AND ua.kind IS DISTINCT FROM 'CASH'
)
UPDATE thc.user_accounts ua
SET institution_id = m.institution_id
FROM matches m
WHERE m.account_id = ua.id AND m.n = 1;

-- 4. Widen the name rule ------------------------------------------------------
ALTER TABLE thc.user_accounts DROP CONSTRAINT IF EXISTS uk_user_accounts_user_id_identification;
CREATE UNIQUE INDEX IF NOT EXISTS uk_user_accounts_active_name
    ON thc.user_accounts (
        user_id,
        COALESCE(institution_id, '00000000-0000-0000-0000-000000000000'::uuid),
        COALESCE(kind, ''),
        lower(btrim(identification))
    )
    WHERE deactivated_at IS NULL;
COMMENT ON INDEX thc.uk_user_accounts_active_name IS
    'An active account name is unique per user, institution and type, ignoring case and edge spaces.';

-- 5. Expose institution_id in the balance view (appended: CREATE OR REPLACE
--    VIEW can only add columns at the end, so list them instead of ua.*) ------
CREATE OR REPLACE VIEW thc.user_accounts_with_balance WITH (security_invoker = on) AS
SELECT
    ua.id, ua.user_id, ua.group_id, ua.identification, ua.kind, ua.currency,
    ua.created_at, ua.updated_at, ua.deactivated_at, ua.credit_limit,
    ua.bill_closing_day, ua.bill_due_day, ua.created_by, ua.last_modified_by,
    COALESCE(SUM(t.amount), 0) AS current_amount,
    COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) AS total_income,
    COALESCE(SUM(CASE WHEN t.amount < 0 THEN -t.amount ELSE 0 END), 0) AS total_expense,
    ua.institution_id
FROM thc.user_accounts ua
LEFT JOIN thc.transactions t ON t.account_id = ua.id AND t.deactivated_at IS NULL
GROUP BY ua.id;
