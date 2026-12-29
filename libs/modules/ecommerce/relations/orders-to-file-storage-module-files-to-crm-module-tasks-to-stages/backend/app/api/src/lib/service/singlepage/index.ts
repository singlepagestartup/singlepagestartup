import { and, eq, inArray } from "drizzle-orm";
import { createService as createTaskOrder } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/app/api/src/lib/bootstrap";
import { createService as createOrderFile } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/app/api/src/lib/bootstrap";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages/backend/repository/database";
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
    const evidence = input.detail.evidence;
    if (!evidence) return { data: input };
    const kind = evidence.kind;
    let fileId: string | undefined;
    let orderId: string | undefined;
    switch (kind) {
      case "model-result":
        if (!evidence.fileId) {
          return { data: input };
        }
        fileId = evidence.fileId;
        break;
      case "delivery":
      case "file-access":
        if (input.evidenceReference !== "order-file") return { data: input };
        fileId =
          evidence.kind === "delivery" ? evidence.deliveryId : evidence.grantId;
        orderId = evidence.orderId;
        break;
      default:
        return { data: input };
    }
    if (!fileId)
      throw new Error(
        "Validation error. File evidence requires the order result file",
      );
    const attachment = {
      taskId: input.taskId,
      orderId,
      fileId,
      variant:
        kind === "model-result"
          ? ("result-preview" as const)
          : ("result-original" as const),
    };
    const detail = {
      ...input.detail,
      evidence:
        evidence.kind === "delivery"
          ? { kind: evidence.kind, stage: evidence.stage }
          : { kind },
    };
    return {
      data: { ...input, detail },
      attach: async (taskStageId: string) => {
        const orderFileId = await this.orderFile(attachment);
        if (!orderFileId)
          throw new Error(
            "Validation error. The result file must belong to this task's order",
          );
        await this.create({
          data: { taskStageId, orderFileId, variant: kind },
        });
      },
    };
  }

  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    for (const {
      eventId,
      variant,
      orderId,
      fileId,
    } of await this.filesForEvents(eventIds)) {
      switch (variant) {
        case "model-result":
          values.set(eventId, {
            detail: { evidence: { kind: variant, fileId } },
          });
          break;
        case "file-access":
          values.set(eventId, {
            detail: { evidence: { kind: variant, orderId, grantId: fileId } },
          });
          break;
        case "delivery":
          values.set(eventId, {
            detail: {
              evidence: { kind: variant, orderId, deliveryId: fileId },
            },
          });
          break;
      }
    }
    return values;
  }

  private async orderFile(input: {
    taskId: string;
    orderId?: string;
    fileId: string;
    variant: "result-preview" | "result-original";
  }) {
    const orderFile = createOrderFile(this.appAssembly).readProjection(
      "order_file",
    );
    const taskOrder = createTaskOrder(this.appAssembly).readProjection(
      "task_order",
    );
    await orderFile.track();
    await taskOrder.track();
    const [file] = await this.readQueries
      .select({ id: orderFile.records.id })
      .from(orderFile.records)
      .innerJoin(
        taskOrder.records,
        eq(taskOrder.records.orderId, orderFile.records.orderId),
      )
      .where(
        and(
          eq(taskOrder.records.taskId, input.taskId),
          eq(orderFile.records.fileStorageModuleFileId, input.fileId),
          eq(orderFile.records.variant, input.variant),
          input.orderId
            ? eq(orderFile.records.orderId, input.orderId)
            : undefined,
        ),
      )
      .orderBy(orderFile.records.id)
      .limit(1);
    return file?.id;
  }

  private async filesForEvents(eventIds: string[]) {
    if (!eventIds.length) return [];
    const eventLink = this.readProjection("event_file_links");
    const orderFile = createOrderFile(this.appAssembly).eventHistoryProjection(
      "event_order_files",
    );
    await eventLink.track({
      and: [{ column: "taskStageId", method: "inArray", value: eventIds }],
    });
    await orderFile.track();
    return this.readQueries
      .select({
        eventId: eventLink.records.taskStageId,
        variant: eventLink.records.variant,
        orderId: orderFile.records.orderId,
        fileId: orderFile.records.fileStorageModuleFileId,
      })
      .from(eventLink.records)
      .innerJoin(
        orderFile.records,
        eq(orderFile.records.id, eventLink.records.orderFileId),
      )
      .where(inArray(eventLink.records.taskStageId, eventIds));
  }
}
