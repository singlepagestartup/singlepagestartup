import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  createAppAssembly,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { createServices } from "@sps/crm/backend/app/api/src/lib/services";
import { Table as Stage } from "@sps/crm/models/stage/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Table as TaskOrder } from "@sps/crm/relations/tasks-to-ecommerce-module-orders/backend/repository/database";
import { Table as TaskEvent } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as OrderFile } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as File } from "@sps/file-storage/models/file/backend/repository/database";
import type { TTaskEvidence } from "@sps/crm/models/task/sdk/model";

afterAll(() => getPostgresClient().end());

it("restores accepted and delivered files and the original payment on a repeated CRM history read", async () => {
  const rollback = new Error("Rollback CRM evidence fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const tx = consistencyContext.getStore()!.database!;
      const events = createServices(createAppAssembly()).tasksToStages;
      const [stage] = await tx
        .insert(Stage)
        .values({
          key: "review",
          name: "Review",
          configuration: { actions: [] },
        })
        .returning();
      const [task] = await tx
        .insert(Task)
        .values({
          stageId: stage.key,
          status: "active",
          openingKey: randomUUID(),
          openingDigest: randomUUID(),
        })
        .returning();
      const [intent] = await tx
        .insert(PaymentIntent)
        .values({ amount: 100, status: "succeeded" })
        .returning();
      const [order] = await tx
        .insert(Order)
        .values({
          type: "history",
          fulfillmentWork: sql`jsonb_build_object('paid',jsonb_build_object('paymentIntentId',${intent.id}::text))`,
        })
        .returning();
      await tx.insert(TaskOrder).values({ taskId: task.id, orderId: order.id });
      const [preview, original] = await tx
        .insert(File)
        .values(
          ["preview", "original"].map((name) => ({
            file: randomUUID() + name,
          })),
        )
        .returning();
      await tx.insert(OrderFile).values([
        {
          orderId: order.id,
          fileStorageModuleFileId: preview.id,
          variant: "result-preview",
        },
        {
          orderId: order.id,
          fileStorageModuleFileId: original.id,
          variant: "result-original",
        },
      ]);
      let revision = 0;
      async function append(
        evidence: TTaskEvidence,
        evidenceReference?: string,
      ) {
        return events.append({
          taskId: task.id,
          stageId: stage.id,
          revision: ++revision,
          status: "active",
          kind: "transitioned",
          assignmentRevision: 1,
          operationDigest: randomUUID(),
          operationKey: randomUUID(),
          variant: "history",
          detail: { evidence },
          evidenceReference,
        });
      }
      const assertions: {
        evidence: TTaskEvidence;
        reference?: string;
        persisted: Record<string, unknown>;
      }[] = [
        {
          evidence: {
            kind: "result-accepted",
            orderId: order.id,
            fileId: preview.id,
          },
          persisted: { kind: "result-accepted" },
        },
        {
          evidence: { kind: "model-result", fileId: preview.id },
          persisted: { kind: "model-result" },
        },
        {
          evidence: {
            kind: "delivery",
            orderId: order.id,
            deliveryId: original.id,
            stage: "delivered",
          },
          reference: "order-file",
          persisted: { kind: "delivery", stage: "delivered" },
        },
        {
          evidence: {
            kind: "file-access",
            orderId: order.id,
            grantId: original.id,
          },
          reference: "order-file",
          persisted: { kind: "file-access" },
        },
        {
          evidence: {
            kind: "payment",
            orderId: order.id,
            paymentId: intent.id,
          },
          reference: "order-payment",
          persisted: { kind: "payment" },
        },
        {
          evidence: {
            kind: "payment",
            orderId: order.id,
            paymentId: "acquirer-test-003",
          },
          persisted: { kind: "payment", paymentId: "acquirer-test-003" },
        },
        {
          evidence: {
            kind: "delivery",
            orderId: order.id,
            deliveryId: "carrier-event-17",
            stage: "in-transit",
          },
          persisted: {
            kind: "delivery",
            deliveryId: "carrier-event-17",
            stage: "in-transit",
          },
        },
        {
          evidence: { kind: "model-result" },
          persisted: { kind: "model-result" },
        },
      ];
      for (const { evidence, reference, persisted } of assertions) {
        const row = await append(evidence, reference);
        const [saved] = await tx
          .select({ detail: TaskEvent.detail })
          .from(TaskEvent)
          .where(eq(TaskEvent.id, row.id));
        expect(saved.detail.evidence).toEqual(persisted);
        const seen = await events.findById({ id: row.id });
        expect(seen?.detail.evidence).toEqual(evidence);
        expect(
          (await events.byOperation(task.id, row.operationKey))?.detail
            .evidence,
        ).toEqual(evidence);
      }
      await expect(
        append({ kind: "model-result", fileId: original.id }),
      ).rejects.toThrow("result file");
      await expect(
        append(
          { kind: "file-access", orderId: order.id, grantId: preview.id },
          "order-file",
        ),
      ).rejects.toThrow("result file");
      await expect(
        append(
          { kind: "payment", orderId: order.id, paymentId: randomUUID() },
          "order-payment",
        ),
      ).rejects.toThrow();
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
