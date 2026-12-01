import { sql } from "drizzle-orm";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { migrate } from "./config";

async function migrateAllocations() {
  const db = getDrizzle({});
  const [legacy] = await db.execute(sql`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sps_ee_order_transaction'
      AND column_name = 'currency_id'
  `);
  if (legacy) {
    const [mismatch] = await db.execute(sql`
      SELECT a.id FROM sps_ee_order_transaction a
      LEFT JOIN sps_bg_transaction t ON t.id = a.transaction_id
      WHERE a.currency_id::text IS DISTINCT FROM
        CASE
          WHEN a.charge_id IS NOT NULL THEN (
            SELECT charge->>'currencyId'
            FROM jsonb_array_elements(t.wallet_posting->'charges') AS charge
            WHERE charge->>'id' = a.charge_id
          )
          WHEN a.purpose = 'exchange-credit' THEN t.wallet_posting->'acceptedTerms'->>'targetCurrencyId'
          ELSE t.currency_id::text
        END
      LIMIT 1
    `);
    if (mismatch) {
      throw new Error(
        `Allocation ${mismatch.id} has a different currency on its receipt. Reconcile this record before migrating.`,
      );
    }
  }
  await migrate.migrate();
}

migrateAllocations().catch((error) => {
  console.error(error);
  process.exit(1);
});
