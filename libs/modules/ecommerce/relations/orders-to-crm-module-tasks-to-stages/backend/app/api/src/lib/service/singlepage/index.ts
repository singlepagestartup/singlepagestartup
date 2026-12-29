import { eq, and, inArray } from "drizzle-orm";
import { createService as createTaskEvent } from "@sps/crm/relations/tasks-to-stages/backend/app/api/src/lib/bootstrap";
import { createService as createTaskOrder } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/app/api/src/lib/bootstrap";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
  ITaskEventReferenceStore,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Service
  extends CRUDService<typeof Table.$inferSelect>
  implements ITaskEventReferenceStore
{
  prepare(input: ITaskEventReferenceInput) {
    const { orderId, evidence, ...detail } = input.detail;
    let rest = evidence;
    let variant: string | undefined;
    let evidenceOrder: string | undefined;
    if (
      evidence &&
      "orderId" in evidence &&
      !(
        input.evidenceReference === "order-file" &&
        (evidence.kind === "delivery" || evidence.kind === "file-access")
      )
    ) {
      const { orderId: referencedOrder, ...remaining } = evidence;
      evidenceOrder = referencedOrder;
      rest = remaining;
      variant = "evidence-" + evidence.kind;
    }
    if (!orderId && !evidenceOrder) return { data: input };
    return {
      data: {
        ...input,
        detail: { ...detail, ...(rest && { evidence: rest }) },
      },
      attach: async (taskToStageId: string) => {
        if (orderId) {
          await this.create({
            data: {
              taskToStageId,
              ecommerceModuleOrderId: orderId,
              variant: "order",
            },
          });
        }
        if (!variant || !evidenceOrder) return;
        await this.create({
          data: {
            taskToStageId,
            ecommerceModuleOrderId: evidenceOrder,
            variant,
          },
        });
      },
    };
  }
  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) return values;
    const [links, openingOrders] = await Promise.all([
      this.find({
        params: {
          filters: {
            and: [
              { column: "taskToStageId", method: "inArray", value: eventIds },
              {
                column: "variant",
                method: "inArray",
                value: ["order", "evidence-delivery", "evidence-file-access"],
              },
            ],
          },
        },
      }),
      this.openingOrders(eventIds),
    ]);
    for (const {
      taskToStageId: id,
      ecommerceModuleOrderId: orderId,
      variant,
    } of links) {
      const detail = values.get(id)?.detail ?? {};
      switch (variant) {
        case "order":
          detail.orderId = orderId;
          break;
        case "evidence-delivery":
          detail.evidence = { kind: "delivery", orderId };
          break;
        case "evidence-file-access":
          detail.evidence = { kind: "file-access", orderId };
          break;
      }
      values.set(id, { detail });
    }
    for (const { eventId, orderId } of openingOrders) {
      const detail = values.get(eventId)?.detail ?? {};
      values.set(eventId, { detail: { ...detail, orderId } });
    }
    return values;
  }

  private async openingOrders(eventIds: string[]) {
    const taskEvent = createTaskEvent(this.appAssembly).readProjection(
      "event_taskEvent",
    );
    const taskOrder = createTaskOrder(this.appAssembly).readProjection(
      "event_taskOrder",
    );
    await taskEvent.track();
    await taskOrder.track();
    return this.readQueries
      .select({
        eventId: taskEvent.records.id,
        orderId: taskOrder.records.orderId,
      })
      .from(taskEvent.records)
      .innerJoin(
        taskOrder.records,
        and(
          eq(taskOrder.records.taskId, taskEvent.records.taskId),
          eq(taskOrder.records.variant, "opening"),
        ),
      )
      .where(
        and(
          inArray(taskEvent.records.id, eventIds),
          eq(taskEvent.records.kind, "opened"),
        ),
      );
  }
}
