import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/requests-to-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;

  prepare(input: ITaskEventReferenceInput) {
    const { formId, ...detail } = input.detail;
    if (input.causeType !== "request" || !input.causeId) {
      if (formId) {
        throw new Error(
          "Validation error. Form intake requires a submitted request",
        );
      }
      return { data: input };
    }
    const requestId = input.causeId;
    return {
      data: { ...input, causeId: null, detail },
      attach: async (taskToStageId: string) => {
        if (formId) {
          const forms = await this.repository.submissionForms([requestId]);
          if (forms.get(requestId) !== formId) {
            throw new Error(
              "Validation error. The request belongs to a different form",
            );
          }
        }
        await this.create({
          data: { requestId, taskToStageId, variant: "cause" },
        });
      },
    };
  }

  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) {
      return values;
    }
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
    const forms = await this.repository.submissionForms(
      links.map(({ requestId }) => requestId),
    );
    for (const { taskToStageId, requestId } of links) {
      const formId = forms.get(requestId);
      values.set(taskToStageId, {
        causeId: requestId,
        ...(formId && { detail: { formId } }),
      });
    }
    return values;
  }
}
