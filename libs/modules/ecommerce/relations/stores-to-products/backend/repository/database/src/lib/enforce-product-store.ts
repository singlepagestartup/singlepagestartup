import { upgradeDepositProducts } from "./upgrade-deposit-products";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";

const db = getPostgresClient();
try {
  await db.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtextextended('sps_ee_one_store_per_product', 0))`;
    const [existing] = await tx`
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'sps_ee_ss_to_ps_vn7'::regclass
        AND conname = 'sps_ee_one_store_per_product'
        AND contype = 'x'`;
    if (existing) {
      return;
    }

    await tx`CREATE EXTENSION IF NOT EXISTS btree_gist`;
    await tx`LOCK TABLE sps_ee_ss_to_ps_vn7 IN ACCESS EXCLUSIVE MODE`;
    const [conflict] = await tx`
      SELECT pt_id, count(DISTINCT se_id) AS stores
      FROM sps_ee_ss_to_ps_vn7
      GROUP BY pt_id
      HAVING count(DISTINCT se_id) > 1
      ORDER BY pt_id LIMIT 1`;
    if (conflict) {
      throw new Error(
        `Conflict error. Product ${conflict.pt_id} has offers in ${conflict.stores} stores. Review active and archived offers for this product before retrying the migration.`,
      );
    }

    // Drizzle does not express exclusion constraints. Different SKUs may share the same store.
    await tx`ALTER TABLE sps_ee_ss_to_ps_vn7
      ADD CONSTRAINT sps_ee_one_store_per_product
      EXCLUDE USING gist (pt_id WITH =, se_id WITH <>)`;
  });
  await getDrizzle({}).transaction(upgradeDepositProducts);
} finally {
  await db.end();
}
