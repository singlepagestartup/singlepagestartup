import {
  getPostgresClient,
  readCaptureCatalog,
} from "@sps/shared-backend-database-config";
import { getTableUniqueName } from "drizzle-orm";
import { Table } from "./schema";

const db = getPostgresClient();
try {
  const catalog = await readCaptureCatalog();
  const installed = await db.begin(async (tx) => {
    // Cascades never enter the deleted relation's repository. Run the same
    // cleanup for direct SQL and cascades, inside the original transaction.
    await tx`CREATE OR REPLACE FUNCTION public.sps_rc_remove_record_permissions()
      RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $fn$
      DECLARE record_id text; record_path text; trash_path text; cascade_path text;
      BEGIN
        IF TG_ARGV[1] = 'id' THEN
          record_id := OLD.id::text;
        ELSE
          record_id := to_jsonb(OLD)->>TG_ARGV[1];
        END IF;
        record_path := TG_ARGV[0] || record_id;
        trash_path := TG_ARGV[0] || 'trash/' || record_id;
        cascade_path := TG_ARGV[0] || 'cascade/' || record_id;
        DELETE FROM ${tx(getTableUniqueName(Table))}
          WHERE ${tx(Table.type.name)} = 'HTTP'
            AND (${tx(Table.path.name)} = record_path
              OR starts_with(${tx(Table.path.name)}, record_path || '/')
              OR ${tx(Table.path.name)} = trash_path
              OR starts_with(${tx(Table.path.name)}, trash_path || '/')
              OR ${tx(Table.path.name)} = cascade_path
              OR starts_with(${tx(Table.path.name)}, cascade_path || '/')
              OR (TG_ARGV[0] = '/api/file-storage/files/' AND (
                ${tx(Table.path.name)} ~ ('^/api/rbac/subjects/[^/]+/file-storage-module/files/' || record_id || '/content$')
                OR ${tx(Table.path.name)} ~ ('^/api/rbac/subjects/[^/]+/ecommerce-module/orders/[^/]+/work/artifacts/' || record_id || '$')
              )));
        RETURN NULL;
      END $fn$`;
    await tx`CREATE OR REPLACE FUNCTION public.sps_rc_bind_record_cleanup(
      resource_name text, topic text, id_column text
    ) RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog AS $fn$
      DECLARE target regclass := to_regclass(resource_name);
        prefix text := '/api/' || replace(topic, '.', '/') || '/';
      BEGIN
        IF target IS NULL OR id_column IS NULL THEN RETURN false; END IF;
        IF EXISTS (
          SELECT FROM pg_trigger
          WHERE tgrelid = target AND tgname = 'sps_rc_record_delete'
            AND tgfoid = 'public.sps_rc_remove_record_permissions()'::regprocedure
            AND tgtype = 9 AND tgenabled IN ('O','A')
            AND tgargs = convert_to(prefix, 'UTF8') || decode('00', 'hex')
              || convert_to(id_column, 'UTF8') || decode('00', 'hex')
        ) THEN RETURN false; END IF;
        EXECUTE format('CREATE OR REPLACE TRIGGER sps_rc_record_delete
          AFTER DELETE ON %s FOR EACH ROW
          EXECUTE FUNCTION public.sps_rc_remove_record_permissions(%L, %L)',
          target, prefix, id_column);
        RETURN true;
      END $fn$`;

    // A module migrated after RBAC registers its effective SDK topic here.
    // The catalog below also covers standalone entity migrations.
    const [registry] =
      await tx`SELECT to_regclass('sps_consistency.resource') IS NOT NULL AS installed`;
    if (registry.installed) {
      await tx`CREATE OR REPLACE FUNCTION public.sps_rc_register_record_cleanup()
        RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $fn$
        BEGIN
          PERFORM public.sps_rc_bind_record_cleanup(NEW.resource, NEW.topic, NEW.columns->>'id');
          RETURN NULL;
        END $fn$`;
      await tx`CREATE OR REPLACE TRIGGER sps_rc_record_registration
        AFTER INSERT OR UPDATE OF topic, columns ON sps_consistency.resource
        FOR EACH ROW EXECUTE FUNCTION public.sps_rc_register_record_cleanup()`;
    }
    const rows = await tx`
      SELECT public.sps_rc_bind_record_cleanup(resource, topic, columns->>'id') AS installed
      FROM jsonb_to_recordset(${JSON.stringify(catalog)}::text::jsonb)
        AS resource(resource text, topic text, columns jsonb)
    `;
    return rows.filter((row) => row.installed).length;
  });
  console.log(`Installed ${installed} record permission cleanup triggers`);
} finally {
  await db.end();
}
