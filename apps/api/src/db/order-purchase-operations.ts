import "../../env";
import { getTableName, sql } from "drizzle-orm";
import { z } from "zod";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";

// The review build with Order migration 0010 could have accepted purchases.
// Preserve the saved terms even when the catalog or cart has changed since.
const attemptSchema = z.object({
  requestFingerprint: z.string().min(1),
  cartFingerprint: z.string().min(1),
  depositWalletId: z.uuid().optional(),
});

export async function transfer(db: ReturnType<typeof getDrizzle>) {
  const [legacy] = await db.execute(sql`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = ${getTableName(Order)}
    AND column_name = 'purchase_key'
  `);
  if (!legacy) {
    return;
  }
  const pending = sql`purchase_key IS NOT NULL OR purchase_attempt IS NOT NULL
    OR payment_receipt_pending OR fulfillment_notification_status IS NOT NULL`;
  const [work] = await db.execute(
    sql`SELECT 1 FROM ${Order} WHERE ${pending} LIMIT 1`,
  );
  if (!work) {
    return;
  }
  const { createAppAssembly, withConsistencyDatabase } =
    await import("@sps/shared-backend-api");
  const { configureSubjectRecordAccess } =
    await import("@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap");
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { subjectsToEcommerceModuleOrders } = subject.module;
  const effects = subject.modules.ecommerce.order.paymentEffects;

  const count = await db.transaction((tx) =>
    withConsistencyDatabase(tx, async () => {
      const orders = await tx.execute<{
        id: string;
        purchase_key: string | null;
        purchase_attempt: unknown;
        payment_receipt_pending: boolean;
        fulfillment_notification_status: string | null;
      }>(sql`SELECT id, purchase_key, purchase_attempt, payment_receipt_pending,
        fulfillment_notification_status FROM ${Order} WHERE ${pending} ORDER BY id FOR UPDATE`);
      for (const order of orders) {
        if (order.purchase_key !== null || order.purchase_attempt !== null) {
          const key = z.string().min(1).parse(order.purchase_key);
          const terms = attemptSchema.parse(order.purchase_attempt);
          const owners = await subjectsToEcommerceModuleOrders.find({
            params: {
              filters: {
                and: [
                  {
                    column: "ecommerceModuleOrderId",
                    method: "eq",
                    value: order.id,
                  },
                ],
              },
            },
          });
          const ownerIds = new Set(owners.map((owner) => owner.subjectId));
          if (ownerIds.size !== 1) {
            throw new Error(
              `Cannot determine the owner of purchase ${order.id}`,
            );
          }
          await subject.purchaseAttempts.record({
            subjectId: owners[0].subjectId,
            key,
            ecommerceModuleOrderId: order.id,
            ...terms,
          });
        }
        if (order.payment_receipt_pending) {
          await effects.enqueueReceipt(order.id);
        }
        if (order.fulfillment_notification_status !== null) {
          await effects.enqueueNotification(
            order.id,
            z.string().min(1).parse(order.fulfillment_notification_status),
          );
        }
        // An interrupted upgrade can safely run the transfer again.
        await tx.execute(sql`UPDATE ${Order} SET purchase_key = NULL, purchase_attempt = NULL,
          payment_receipt_pending = false, fulfillment_notification_status = NULL WHERE id = ${order.id}`);
      }
      return orders.length;
    }),
  );
  console.log(`Transferred purchase recovery data for ${count} orders`);
}

if (import.meta.main) {
  try {
    await transfer(getDrizzle({}));
  } finally {
    await getPostgresClient().end();
  }
  process.exit(0);
}
