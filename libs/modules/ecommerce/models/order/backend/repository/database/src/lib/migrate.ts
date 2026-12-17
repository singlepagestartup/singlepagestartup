import { getTableName, sql } from "drizzle-orm";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { migrate } from "./config";
import { Table } from "./schema";

// A standalone repository migration must not discard pending work from 0010.
async function assertTransferred() {
  const db = getDrizzle({});
  const [legacy] = await db.execute(sql`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = ${getTableName(Table)}
    AND column_name = 'purchase_key'
  `);
  if (!legacy) {
    return;
  }
  const [pending] = await db.execute(sql`
    SELECT 1 FROM ${Table} WHERE purchase_key IS NOT NULL OR purchase_attempt IS NOT NULL
    OR payment_receipt_pending OR fulfillment_notification_status IS NOT NULL LIMIT 1
  `);
  if (pending) {
    throw new Error(
      "Run npx nx run api:db:migrate to transfer pending purchases before Order 0011.",
    );
  }
}

assertTransferred().then(
  () => migrate.migrate(),
  async (error) => {
    await getPostgresClient().end();
    throw error;
  },
);
