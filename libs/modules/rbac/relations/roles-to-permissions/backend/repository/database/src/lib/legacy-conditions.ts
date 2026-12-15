import type postgres from "postgres";

// A fresh install has no grant table. Upgraded installations no longer have
// this column. Check the catalog before issuing a query that references it.
export async function assertNoConditionalGrants(
  sql: postgres.Sql | postgres.TransactionSql,
  tableName: string,
) {
  // 0001 transfers action grants to permissions before 0003 drops condition.
  // An installation upgrading from actions can still have either table.
  const tables = await sql<{ name: string }[]>`
    SELECT relname AS name FROM pg_catalog.pg_class
    JOIN pg_catalog.pg_attribute ON attrelid = pg_class.oid
    WHERE attrelid IN (to_regclass(${tableName}), to_regclass('sps_rc_rs_to_as_mz2'))
      AND attname = 'condition' AND NOT attisdropped
  `;
  for (const { name } of tables) {
    const [grant] = await sql`
      SELECT 1 FROM ${sql(name)} WHERE NULLIF("condition", '') IS NOT NULL LIMIT 1
    `;
    if (grant) {
      throw new Error(
        "Data integrity error. Resolve conditional role grants before upgrading",
      );
    }
  }
}
