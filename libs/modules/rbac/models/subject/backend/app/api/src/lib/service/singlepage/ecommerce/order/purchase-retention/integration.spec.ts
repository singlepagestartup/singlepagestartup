import { randomUUID } from "node:crypto";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { eq } from "drizzle-orm";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as OrderIntent } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as Intent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Action } from "@sps/rbac/models/action/backend/repository/database";
import { Table as SubjectAction } from "@sps/rbac/relations/subjects-to-actions/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { configureSubjectRecordAccess } from "../../../../../bootstrap";
import {
  purchaseOperationType,
  purchaseRetentionMs,
} from "../purchase-attempt";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("expires abandoned and settled purchase actions without losing payment recovery or extending the retry window", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const rollback = new Error("Rollback action retention fixtures");

  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const [buyer] = await tx
          .insert(Subject)
          .values({ slug: randomUUID() })
          .returning();
        const { action } = subject.module;
        const before = Date.now();
        const stale = new Date(before - purchaseRetentionMs - 60_000);

        async function attempt(status: string, updatedAt = new Date()) {
          const [order] = await tx
            .insert(Order)
            .values({
              status,
              type: status === "new" ? "cart" : "history",
              updatedAt,
            })
            .returning();
          const operation = await action.createOperation({
            id: randomUUID(),
            payload: {
              type: purchaseOperationType,
              ecommerceModuleOrderId: order.id,
              requestFingerprint: randomUUID(),
              cartFingerprint: randomUUID(),
            },
          });
          await tx
            .insert(SubjectAction)
            .values({ actionId: operation.id, subjectId: buyer.id });
          await tx
            .update(Action)
            .set({ updatedAt })
            .where(eq(Action.id, operation.id));
          const read = () =>
            action.findOperation({
              id: operation.id,
              type: purchaseOperationType,
            });
          return { order, operation, read };
        }

        const cart = await attempt("new");
        const abandoned = await attempt("new", stale);
        const paid = await attempt("paid");
        const interrupted = await attempt("paying", stale);
        const [intent] = await tx
          .insert(Intent)
          .values({
            status: "requires_reconciliation",
            checkoutDispatchState: "dispatching",
          })
          .returning();
        await tx.insert(OrderIntent).values({
          orderId: interrupted.order.id,
          billingModulePaymentIntentId: intent.id,
        });
        await expect(
          subject.modules.ecommerce.order.delete({ id: paid.order.id }),
        ).rejects.toThrow("recorded purchase attempt");

        await subject.cleanUpActions();
        expect(await abandoned.read()).toBeUndefined();
        expect(
          await tx
            .select()
            .from(SubjectAction)
            .where(eq(SubjectAction.actionId, abandoned.operation.id)),
        ).toHaveLength(0);
        expect(await cart.read()).toMatchObject({ expiresAt: null });
        expect(await interrupted.read()).toMatchObject({ expiresAt: null });
        const expiresAt = (await paid.read())?.expiresAt;
        expect(expiresAt?.getTime()).toBeGreaterThanOrEqual(
          before + purchaseRetentionMs,
        );
        expect(expiresAt?.getTime()).toBeLessThanOrEqual(
          Date.now() + purchaseRetentionMs,
        );

        await tx
          .update(Intent)
          .set({ status: "succeeded" })
          .where(eq(Intent.id, intent.id));
        await tx
          .update(Order)
          .set({ status: "paid" })
          .where(eq(Order.id, interrupted.order.id));
        await subject.cleanUpActions();
        expect((await paid.read())?.expiresAt).toEqual(expiresAt);
        expect((await interrupted.read())?.expiresAt).toBeInstanceOf(Date);

        await action.purgeExpired({
          now: new Date(Date.now() + purchaseRetentionMs + 1_000),
        });
        expect(await paid.read()).toBeUndefined();
        expect(await cart.read()).toBeDefined();
        expect(
          await tx.select().from(Order).where(eq(Order.id, paid.order.id)),
        ).toHaveLength(1);
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});
