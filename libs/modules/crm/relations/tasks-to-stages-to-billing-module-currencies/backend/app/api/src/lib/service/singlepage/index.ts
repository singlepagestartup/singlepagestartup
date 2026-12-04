import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-billing-module-currencies/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
  ITaskEventReferenceStore,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Service
  extends CRUDService<typeof Table.$inferSelect>
  implements ITaskEventReferenceStore
{
  prepare(input: ITaskEventReferenceInput) {
    const { budgetCurrencyId, cartSelection, ...detail } = input.detail;
    const { currencyId, ...cart } = cartSelection ?? {};
    if (!budgetCurrencyId && !currencyId) return { data: input };
    return {
      data: {
        ...input,
        detail: { ...detail, ...(cartSelection && { cartSelection: cart }) },
      },
      attach: async (taskToStageId: string) => {
        if (budgetCurrencyId)
          await this.create({
            data: {
              taskToStageId,
              billingModuleCurrencyId: budgetCurrencyId,
              variant: "budget",
            },
          });
        if (currencyId)
          await this.create({
            data: {
              taskToStageId,
              billingModuleCurrencyId: currencyId,
              variant: "cart",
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
            { column: "variant", method: "inArray", value: ["budget", "cart"] },
          ],
        },
      },
    });
    for (const { taskToStageId, billingModuleCurrencyId, variant } of links) {
      const current = values.get(taskToStageId)?.detail ?? {};
      values.set(taskToStageId, {
        detail: {
          ...current,
          ...(variant === "budget"
            ? { budgetCurrencyId: billingModuleCurrencyId }
            : { cartSelection: { currencyId: billingModuleCurrencyId } }),
        },
      });
    }
    return values;
  }
}
