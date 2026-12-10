import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/actions-to-crm-module-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  prepare(input: ITaskEventReferenceInput) {
    const { replyActionId, ...detail } = input.detail ?? {};
    if (!replyActionId) return { data: input };
    return {
      data: { ...input, detail },
      attach: (eventId: string) =>
        this.attachReplyAction(eventId, replyActionId),
    };
  }

  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) return values;
    const links = await this.find({
      params: {
        filters: {
          and: [
            {
              column: "crmModuleTaskStageId",
              method: "inArray",
              value: eventIds,
            },
            { column: "variant", method: "eq", value: "reply" },
          ],
        },
      },
    });
    for (const row of links)
      values.set(row.crmModuleTaskStageId, {
        detail: { replyActionId: row.actionId },
      });
    return values;
  }

  async replyAction(eventId: string) {
    const references = await this.read([eventId]);
    return references.get(eventId)?.detail?.replyActionId;
  }

  async attachReplyAction(eventId: string, actionId: string) {
    await this.create({
      data: { actionId, crmModuleTaskStageId: eventId, variant: "reply" },
    });
  }
}
