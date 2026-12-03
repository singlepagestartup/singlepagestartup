import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/forms-to-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  prepare(input: ITaskEventReferenceInput) {
    const { formId, ...detail } = input.detail;
    if (!formId) return { data: input };
    return {
      data: { ...input, detail },
      attach: async (taskToStageId: string) => {
        await this.create({
          data: { formId, taskToStageId, variant: "intake" },
        });
      },
    };
  }

  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) return values;
    const rows = await this.find({
      params: {
        filters: {
          and: [
            { column: "taskToStageId", method: "inArray", value: eventIds },
            { column: "variant", method: "eq", value: "intake" },
          ],
        },
      },
    });
    for (const { taskToStageId, formId } of rows)
      values.set(taskToStageId, { detail: { formId } });
    return values;
  }
}
