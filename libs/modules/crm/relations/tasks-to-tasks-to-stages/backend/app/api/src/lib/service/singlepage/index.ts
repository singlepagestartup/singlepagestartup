import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  prepare(input: ITaskEventReferenceInput) {
    const evidence = input.detail.evidence;
    if (evidence?.kind !== "order-created" || !evidence.orderTaskId)
      return { data: input };
    const { orderTaskId, ...detailEvidence } = evidence;
    const isCause = input.causeId === orderTaskId;
    return {
      data: {
        ...input,
        ...(isCause && { causeId: null }),
        detail: { ...input.detail, evidence: detailEvidence },
      },
      attach: async (taskToStageId: string) => {
        await this.create({
          data: {
            taskId: orderTaskId,
            taskToStageId,
            variant: isCause ? "evidence-cause" : "evidence",
          },
        });
      },
    };
  }

  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) return values;
    const links = await this.find({
      params: {
        filters: {
          and: [
            { column: "taskToStageId", method: "inArray", value: eventIds },
            {
              column: "variant",
              method: "inArray",
              value: ["evidence", "evidence-cause"],
            },
          ],
        },
      },
    });
    for (const { taskId: orderTaskId, taskToStageId, variant } of links)
      values.set(taskToStageId, {
        ...(variant === "evidence-cause" && { causeId: orderTaskId }),
        detail: { evidence: { kind: "order-created", orderTaskId } },
      });
    return values;
  }
}
