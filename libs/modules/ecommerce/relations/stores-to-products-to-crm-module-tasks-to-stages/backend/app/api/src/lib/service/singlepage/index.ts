import { eq, and, inArray } from "drizzle-orm";
import { createService as createOffer } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/bootstrap";
import { createService as createTaskEvent } from "@sps/crm/relations/tasks-to-stages/backend/app/api/src/lib/bootstrap";
import { createService as createTaskOffer } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks/backend/app/api/src/lib/bootstrap";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
  ITaskEventReferenceStore,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Service
  extends CRUDService<typeof Table.$inferSelect>
  implements ITaskEventReferenceStore
{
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
        if (productId && !(await this.matchesProduct(offerId, productId))) {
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
      this.selectedOffers(eventIds),
      this.openingOffers(eventIds),
    ]);
    for (const { eventId, offerId, productId } of [
      ...selections,
      ...openingOffers,
    ]) {
      values.set(eventId, { detail: { offerId, productId } });
    }
    return values;
  }

  private async openingOffers(eventIds: string[]) {
    const offer = createOffer(this.appAssembly).taskHistoryProjection(
      "event_offer",
    );
    const taskEvent = createTaskEvent(this.appAssembly).readProjection(
      "event_taskEvent",
    );
    const taskOffer = createTaskOffer(this.appAssembly).readProjection(
      "event_taskOffer",
    );
    await offer.track();
    await taskEvent.track();
    await taskOffer.track();
    return this.readQueries
      .select({
        eventId: taskEvent.records.id,
        offerId: offer.records.id,
        productId: offer.records.productId,
      })
      .from(taskEvent.records)
      .innerJoin(
        taskOffer.records,
        and(
          eq(taskOffer.records.taskId, taskEvent.records.taskId),
          eq(taskOffer.records.variant, "opening"),
        ),
      )
      .innerJoin(offer.records, eq(offer.records.id, taskOffer.records.offerId))
      .where(
        and(
          inArray(taskEvent.records.id, eventIds),
          eq(taskEvent.records.kind, "opened"),
        ),
      );
  }

  private async selectedOffers(eventIds: string[]) {
    const offer = createOffer(this.appAssembly).taskHistoryProjection(
      "event_offer",
    );
    const links = this.readProjection("event_links");
    await offer.track();
    await links.track();
    return this.readQueries
      .select({
        eventId: links.records.taskToStageId,
        offerId: offer.records.id,
        productId: offer.records.productId,
      })
      .from(links.records)
      .innerJoin(
        offer.records,
        eq(links.records.ecommerceModuleStoresToProductsId, offer.records.id),
      )
      .where(
        and(
          inArray(links.records.taskToStageId, eventIds),
          eq(links.records.variant, "offer"),
        ),
      );
  }
  private async matchesProduct(offerId: string, productId: string) {
    const offer = createOffer(this.appAssembly).readProjection("event_offer");
    await offer.track();
    const [matchingOffer] = await this.readQueries
      .select({ id: offer.records.id })
      .from(offer.records)
      .where(
        and(
          eq(offer.records.id, offerId),
          eq(offer.records.productId, productId),
        ),
      )
      .limit(1);
    return Boolean(matchingOffer);
  }
}
