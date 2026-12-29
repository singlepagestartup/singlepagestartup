import { getDrizzle } from "@sps/shared-backend-database-config";
import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { PgDialect } from "drizzle-orm/pg-core";
import { migrate } from "./config";

async function upgrade() {
  const db = getDrizzle({ schema: migrate.schema });
  const [tables] = await db.execute(sql`
    SELECT to_regclass('sl_chat_to_crm_task') AS legacy,
           to_regclass('sps_consistency.resource') AS resources
  `);
  if (tables.legacy) {
    // Keep creation, copy and retirement under the same lock. A conflict
    // rolls back both the data and the generated Drizzle journal entries.
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`LOCK TABLE sl_chat_to_crm_task IN ACCESS EXCLUSIVE MODE`,
      );
      const migrations = readMigrationFiles(migrate);
      const dialect = new PgDialect();
      const session = tx._.session as unknown as Parameters<
        PgDialect["migrate"]
      >[1];
      await dialect.migrate(migrations.slice(0, 4), session, migrate);
      // Only the old format stored channel intake and training placement in a key.
      // Keep the original ID on the primary placement and expand any other topics.
      const [result] = await tx.execute(sql`
        WITH placements AS (
          SELECT old.*, ct.td_id,
            CASE WHEN task.opening_key LIKE 'store-employee-training:%'
              THEN 'employee-training' ELSE old.variant END AS role,
            row_number() OVER (PARTITION BY old.id ORDER BY
              (ct.variant = 'default') DESC, ct.order_index, ct.created_at, ct.id) AS ordinal
          FROM sl_chat_to_crm_task old
          JOIN sps_cm_task task ON task.id = old.crm_task_id
          JOIN sl_cs_to_ts_v33 ct ON ct.ct_id = old.chat_id
          JOIN sl_thread thread ON thread.id = ct.td_id
          WHERE (ct.deleted_at IS NULL OR old.deleted_at IS NOT NULL)
            AND CASE
              WHEN ct.variant = 'order-support' THEN thread.metadata->>'orderSupportTaskId' = task.id::text
              WHEN task.opening_key LIKE 'channel-intake:%' OR task.opening_key LIKE 'store-employee-training:%'
                THEN split_part(task.opening_key, ':', 2) = ct.td_id::text
              ELSE true
            END
        ), copied AS (
          INSERT INTO sl_thread_to_crm_task
            (id, created_at, updated_at, variant, order_index, class_name, thread_id, crm_task_id, deleted_at)
          SELECT CASE WHEN ordinal = 1 THEN id ELSE gen_random_uuid() END,
            created_at, updated_at, role, order_index, class_name, td_id, crm_task_id, deleted_at
          FROM placements p
          WHERE NOT EXISTS (
            SELECT 1 FROM sl_thread_to_crm_task link
            WHERE link.thread_id = p.td_id AND link.crm_task_id = p.crm_task_id
              AND link.deleted_at IS NOT DISTINCT FROM p.deleted_at
          )
        )
        SELECT count(*) AS missing FROM sl_chat_to_crm_task old
        WHERE NOT EXISTS (SELECT 1 FROM placements p WHERE p.id = old.id)
      `);
      if (Number(result.missing)) {
        throw new Error("Cannot migrate task links without a matching thread");
      }
      await dialect.migrate(migrations.slice(4, 5), session, migrate);
    });
  }
  if (tables.resources) {
    await db.execute(sql`
      DELETE FROM sps_consistency.resource
      WHERE resource = 'public.sl_chat_to_crm_task'
        AND to_regclass(resource) IS NULL
    `);
  }
  await migrate.migrate();
}

upgrade().catch((error) => {
  console.error(error);
  process.exit(1);
});
