import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-orders-to-file-storage-module-files/backend/repository/database";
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
    const evidence = input.detail.evidence;
    if (!evidence) return { data: input };
    const kind = evidence.kind;
    let fileId: string | undefined;
    let orderId: string | undefined;
    switch (kind) {
      case "result-accepted":
        fileId = evidence.fileId;
        orderId = evidence.orderId;
        break;
      case "model-result":
        if (input.evidenceReference !== "file") return { data: input };
        fileId = evidence.resultId;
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
        kind === "result-accepted" || kind === "model-result"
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
        const orderFileId = await this.repository.orderFile(attachment);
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
    } of await this.repository.filesForEvents(eventIds)) {
      switch (variant) {
        case "model-result":
          values.set(eventId, {
            detail: { evidence: { kind: variant, resultId: fileId } },
          });
          break;
        case "result-accepted":
          values.set(eventId, {
            detail: { evidence: { kind: variant, orderId, fileId } },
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
}
