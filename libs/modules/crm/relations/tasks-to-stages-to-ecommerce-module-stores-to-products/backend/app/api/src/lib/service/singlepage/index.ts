import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-stores-to-products/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
  ITaskEventReferenceStore,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";
import type { Repository } from "../../repository";
@injectable()
@injectFromBase()
export class Service
  extends CRUDService<typeof Table.$inferSelect>
  implements ITaskEventReferenceStore
{
  declare repository: Repository;
  prepare(input: ITaskEventReferenceInput) {
    const { offerId, productId, cartSelection, ...detail } = input.detail;
    const { offerId: cartOfferId, ...cart } = cartSelection ?? {};
    if (!offerId && !cartOfferId && !productId) return { data: input };
    if (productId && !offerId)
      throw new Error(
        "Validation error. A task selection needs its store offer",
      );
    return {
      data: {
        ...input,
        detail: { ...detail, ...(cartSelection && { cartSelection: cart }) },
      },
      attach: async (taskToStageId: string) => {
        if (
          offerId &&
          productId &&
          !(await this.repository.matchesProduct(offerId, productId))
        )
          throw new Error(
            "Validation error. The task offer does not belong to this product",
          );
        if (offerId)
          await this.create({
            data: {
              taskToStageId,
              ecommerceModuleStoresToProductsId: offerId,
              variant: "offer",
            },
          });
        if (cartOfferId)
          await this.create({
            data: {
              taskToStageId,
              ecommerceModuleStoresToProductsId: cartOfferId,
              variant: "cart",
            },
          });
      },
    };
  }
  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) return values;
    for (const {
      eventId,
      offerId,
      productId,
      variant,
    } of await this.repository.selectedOffers(eventIds)) {
      const current = values.get(eventId)?.detail ?? {};
      values.set(eventId, {
        detail: {
          ...current,
          ...(variant === "offer"
            ? { offerId, productId }
            : { cartSelection: { offerId } }),
        },
      });
    }
    return values;
  }
}
