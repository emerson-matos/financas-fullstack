-- Fix: the original 00000000000000_create_thc_schema.sql granted ALL
-- privileges on every table/sequence in the thc schema to `authenticated`,
-- and blanket SELECT to `anon`.
--
-- `ALL` includes TRUNCATE, REFERENCES and TRIGGER, none of which Postgres
-- Row Level Security filters (RLS only governs SELECT/INSERT/UPDATE/DELETE).
-- Any authenticated role could therefore run `TRUNCATE thc.transactions`
-- (or any other table) and wipe every user's data, regardless of RLS
-- policies. Supabase's own default grants deliberately use
-- `SELECT, INSERT, UPDATE, DELETE` for exactly this reason.
--
-- Separately, `anon` was granted schema USAGE and table SELECT even though
-- every RLS policy in this schema targets `TO authenticated` only and the
-- app has no unauthenticated read path against thc.* — the grant is dead
-- weight that only matters the day someone adds a policy without
-- `TO authenticated` and accidentally exposes data to anonymous callers.
-- Revoke it entirely; RLS ends up being the only thing standing between
-- anon and the data otherwise.
SET search_path TO thc, public;

-- Revoke the overly broad grants (current and default-for-future-objects)
REVOKE ALL ON ALL TABLES IN SCHEMA thc FROM authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA thc FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA thc FROM authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA thc FROM anon;
REVOKE USAGE ON SCHEMA thc FROM anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA thc REVOKE ALL ON TABLES FROM authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA thc REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA thc REVOKE ALL ON SEQUENCES FROM authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA thc REVOKE ALL ON SEQUENCES FROM anon;

-- Re-grant only what PostgREST/the app actually needs: row-level access is
-- enforced by RLS policies, this just controls which commands are
-- reachable at all.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA thc TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA thc TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA thc GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA thc GRANT USAGE, SELECT ON SEQUENCES TO authenticated;
