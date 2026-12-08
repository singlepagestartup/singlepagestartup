import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-crm-module-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";
@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  prepare(input: ITaskEventReferenceInput) {
    const { assigneeId, customerId, previousCustomerId, ...detail } =
      input.detail;
    const subjects = {
      actor: input.actorId,
      assignee: assigneeId,
      customer: customerId,
      "previous-customer": previousCustomerId,
    };
    return {
      data: { ...input, actorId: null, detail },
      attach: async (id: string) => {
        for (const [variant, subjectId] of Object.entries(subjects)) {
          if (subjectId)
            await this.create({
              data: { variant, subjectId, crmModuleTaskToStageId: id },
            });
        }
      },
    };
  }

  async eventsForActor(subjectId: string) {
    const links = await this.find({
      params: {
        filters: {
          and: [
            { column: "subjectId", method: "eq", value: subjectId },
            { column: "variant", method: "eq", value: "actor" },
          ],
        },
      },
    });
    return links.map(({ crmModuleTaskToStageId }) => crmModuleTaskToStageId);
  }

  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) return values;
    const subjects = await this.find({
      params: {
        filters: {
          and: [
            {
              column: "crmModuleTaskToStageId",
              method: "inArray",
              value: eventIds,
            },
          ],
        },
      },
    });
    const details = {
      assignee: "assigneeId",
      customer: "customerId",
      "previous-customer": "previousCustomerId",
    } as const;
    for (const { crmModuleTaskToStageId: id, subjectId, variant } of subjects) {
      const row = values.get(id) ?? { detail: {} };
      if (variant === "actor") row.actorId = subjectId;
      else if (Object.hasOwn(details, variant)) {
        const key = details[variant as keyof typeof details];
        row.detail = { ...row.detail, [key]: subjectId };
      }
      values.set(id, row);
    }
    return values;
  }
}
