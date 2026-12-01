import { sql } from "drizzle-orm";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { migrate } from "./config";

async function migrateBankQuotes() {
  const db = getDrizzle({});
  const [legacy] = await db.execute(sql`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sps_ee_bank_quote'
      AND column_name = 'operation_key'
  `);
  if (legacy) {
    const [mismatch] = await db.execute(sql`
      SELECT q.id FROM sps_ee_bank_quote q
      LEFT JOIN sps_bg_transaction t ON t.id = q.receipt_id
      WHERE q.operation_key IS DISTINCT FROM t.operation_key
         OR q.order_id::text IS DISTINCT FROM t.wallet_posting->'acceptedTerms'->>'orderId'
         OR (q.receipt_id IS NOT NULL AND t.id IS NULL)
      LIMIT 1
    `);
    if (mismatch) {
      throw new Error(
        `Bank quote ${mismatch.id} does not match its confirmation receipt. Reconcile this record before migrating.`,
      );
    }
  }
  await migrate.migrate();
}

migrateBankQuotes().catch((error) => {
  console.error(error);
  process.exit(1);
});
