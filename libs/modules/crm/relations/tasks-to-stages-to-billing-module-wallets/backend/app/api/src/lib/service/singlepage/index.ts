import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-billing-module-wallets/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  prepare(input: ITaskEventReferenceInput) {
    const { budgetPayerWalletId, ...detail } = input.detail;
    if (!budgetPayerWalletId) return { data: input };
    return {
      data: { ...input, detail },
      attach: async (taskToStageId: string) => {
        await this.create({
          data: {
            taskToStageId,
            billingModuleWalletId: budgetPayerWalletId,
            variant: "budget-payer",
          },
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
            { column: "variant", method: "eq", value: "budget-payer" },
          ],
        },
      },
    });
    for (const row of rows)
      values.set(row.taskToStageId, {
        detail: { budgetPayerWalletId: row.billingModuleWalletId },
      });
    return values;
  }
}
