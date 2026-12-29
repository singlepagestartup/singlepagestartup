import { asc, inArray } from "drizzle-orm";
import { createService as createFormRequest } from "@sps/crm/relations/forms-to-requests/backend/app/api/src/lib/bootstrap";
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
          const forms = await this.submissionForms([requestId]);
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
    const forms = await this.submissionForms(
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
  private async submissionForms(requestIds: string[]) {
    const forms = new Map<string, string>();
    if (!requestIds.length) {
      return forms;
    }
    const formRequest = createFormRequest(this.appAssembly).readProjection(
      "submission_forms",
    );
    await formRequest.track();
    const submissions = await this.readQueries
      .select({
        requestId: formRequest.records.requestId,
        formId: formRequest.records.formId,
      })
      .from(formRequest.records)
      .where(inArray(formRequest.records.requestId, requestIds))
      .orderBy(asc(formRequest.records.createdAt), asc(formRequest.records.id));
    for (const { requestId, formId } of submissions) {
      if (!forms.has(requestId)) {
        forms.set(requestId, formId);
      }
    }
    return forms;
  }
}
