import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
  ITaskEventReferenceStore,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import type { Repository } from "../../repository";
@injectable()
@injectFromBase()
export class Service
  extends CRUDService<typeof Table.$inferSelect>
  implements ITaskEventReferenceStore
{
  declare repository: Repository;
  prepare(input: ITaskEventReferenceInput) {
    const { offerId, productId, ...detail } = input.detail;
    if (!offerId) {
      if (productId) {
        throw new Error(
          "Validation error. A task selection needs its store offer",
        );
      }
      return { data: input };
    }
    return {
      data: { ...input, detail },
      attach: async (taskToStageId: string) => {
        if (
          productId &&
          !(await this.repository.matchesProduct(offerId, productId))
        ) {
          throw new Error(
            "Validation error. The task offer does not belong to this product",
          );
        }
        await this.create({
          data: {
            taskToStageId,
            ecommerceModuleStoresToProductsId: offerId,
            variant: "offer",
          },
        });
      },
    };
  }
  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) {
      return values;
    }
    const [selections, openingOffers] = await Promise.all([
      this.repository.selectedOffers(eventIds),
      this.repository.openingOffers(eventIds),
    ]);
    for (const { eventId, offerId, productId } of [
      ...selections,
      ...openingOffers,
    ]) {
      values.set(eventId, { detail: { offerId, productId } });
    }
    return values;
  }
}
