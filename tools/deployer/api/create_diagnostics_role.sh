#!/bin/sh
# Runs against the PostgreSQL task on this manager after the API migration.
# The delivery password is passed over stdin, never as a command argument.
set -eu

container=$1
role=$2
source=$3
IFS= read -r password
case "$password" in
  *[!0-9a-f]*|"") exit 2 ;;
esac
[ "${#password}" -eq 64 ] || exit 2
case "$role" in
  sps_diag_*) ;;
  *) exit 2 ;;
esac
{
  printf '\\set delivery_password %s\n' "$password"
  cat <<'SQL'
BEGIN;
SET LOCAL search_path = pg_catalog;

-- A deployment-owned login may never inherit wider privileges.
SELECT EXISTS (
  SELECT FROM pg_roles WHERE rolname = :'delivery_role'
    AND (NOT rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls
      OR EXISTS (SELECT FROM pg_auth_members WHERE member = pg_roles.oid OR roleid = pg_roles.oid))
) AS unsafe
\gset
\if :unsafe
  DO $$ BEGIN RAISE EXCEPTION 'Unsafe existing diagnostics account'; END $$;
\endif
SELECT format('CREATE ROLE %I WITH LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', :'delivery_role')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'delivery_role')
\gexec
ALTER ROLE :"delivery_role" NOINHERIT PASSWORD :'delivery_password';
ALTER ROLE :"delivery_role" SET search_path TO pg_catalog;
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'delivery_role')
\gexec
GRANT USAGE ON SCHEMA sps_diagnostics TO :"delivery_role";
REVOKE ALL ON TABLE sps_diagnostics.event, sps_diagnostics.delivery, sps_diagnostics.cleanup FROM :"delivery_role";
GRANT INSERT ON sps_diagnostics.event TO :"delivery_role";
GRANT SELECT, INSERT, UPDATE ON sps_diagnostics.delivery TO :"delivery_role";
ALTER TABLE sps_diagnostics.event ENABLE ROW LEVEL SECURITY;
ALTER TABLE sps_diagnostics.delivery ENABLE ROW LEVEL SECURITY;
-- Role grants are intentionally omitted by pg_dump. The policies can be
-- restored before the delivery role exists because they derive its name.
SELECT :'delivery_role' = 'sps_diag_' || substring(encode(sha256(convert_to(:'source', 'UTF8')), 'hex'), 1, 48) AS expected_role
\gset
\if :expected_role
\else
  DO $$ BEGIN RAISE EXCEPTION 'Unexpected diagnostics source account'; END $$;
\endif
DROP POLICY IF EXISTS diagnostics_delivery ON sps_diagnostics.event;
DROP POLICY IF EXISTS diagnostics_delivery ON sps_diagnostics.delivery;
CREATE POLICY diagnostics_delivery ON sps_diagnostics.event FOR INSERT
  WITH CHECK (current_user::text = 'sps_diag_' || substring(encode(sha256(convert_to(source, 'UTF8')), 'hex'), 1, 48));
CREATE POLICY diagnostics_delivery ON sps_diagnostics.delivery FOR ALL
  USING (current_user::text = 'sps_diag_' || substring(encode(sha256(convert_to(source, 'UTF8')), 'hex'), 1, 48))
  WITH CHECK (current_user::text = 'sps_diag_' || substring(encode(sha256(convert_to(source, 'UTF8')), 'hex'), 1, 48));

-- Reject inherited PUBLIC grants and any unrelated grant to this login rather
-- than altering application tables or permissions belonging to the project.
SELECT (
  EXISTS (
    SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
      AND c.oid NOT IN ('sps_diagnostics.event'::regclass, 'sps_diagnostics.delivery'::regclass)
      AND (has_table_privilege(:'delivery_role', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        OR has_any_column_privilege(:'delivery_role', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES'))
  ) OR has_table_privilege(:'delivery_role', 'sps_diagnostics.event', 'SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    OR has_any_column_privilege(:'delivery_role', 'sps_diagnostics.event', 'SELECT,UPDATE,REFERENCES')
    OR has_table_privilege(:'delivery_role', 'sps_diagnostics.delivery', 'DELETE,TRUNCATE,REFERENCES,TRIGGER')
    OR EXISTS (
      SELECT FROM pg_namespace n
      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
        AND has_schema_privilege(:'delivery_role', n.oid, 'CREATE')
    )
    OR EXISTS (
      SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND p.prosecdef
        AND has_function_privilege(:'delivery_role', p.oid, 'EXECUTE')
    )
) AS excessive
\gset
\if :excessive
  DO $$ BEGIN RAISE EXCEPTION 'Review privileges granted to diagnostics account'; END $$;
\endif
COMMIT;
SQL
} | docker exec -i "$container" sh -ec '
  exec psql -Xq --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --no-password \
    -v ON_ERROR_STOP=1 -v delivery_role="$1" -v source="$2"
' sh "$role" "$source"
