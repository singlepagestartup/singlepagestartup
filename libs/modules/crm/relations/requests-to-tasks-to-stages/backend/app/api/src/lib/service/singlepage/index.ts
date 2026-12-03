import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/requests-to-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  prepare(input: ITaskEventReferenceInput) {
    if (input.causeType !== "request" || !input.causeId) return { data: input };
    const requestId = input.causeId;
    return {
      data: { ...input, causeId: null },
      attach: async (taskToStageId: string) => {
        await this.create({
          data: { requestId, taskToStageId, variant: "cause" },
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
            { column: "variant", method: "eq", value: "cause" },
          ],
        },
      },
    });
    for (const link of links)
      values.set(link.taskToStageId, { causeId: link.requestId });
    return values;
  }
}
