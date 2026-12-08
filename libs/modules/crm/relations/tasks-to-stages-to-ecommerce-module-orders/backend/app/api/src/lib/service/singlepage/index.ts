import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-orders/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
  ITaskEventReferenceStore,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";
import type { Repository } from "../../repository";
@injectable()
@injectFromBase()
export class Service
  extends CRUDService<typeof Table.$inferSelect>
  implements ITaskEventReferenceStore
{
  declare repository: Repository;
  prepare(input: ITaskEventReferenceInput) {
    const { orderId, evidence, ...detail } = input.detail;
    let rest = evidence;
    let variant: string | undefined;
    let evidenceOrder: string | undefined;
    if (
      evidence &&
      "orderId" in evidence &&
      evidence.kind !== "result-accepted" &&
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
      this.repository.openingOrders(eventIds),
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
}
