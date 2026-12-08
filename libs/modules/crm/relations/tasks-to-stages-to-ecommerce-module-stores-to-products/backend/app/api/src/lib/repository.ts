import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-stores-to-products/backend/repository/database";

import { and, eq, inArray } from "drizzle-orm";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as TaskEvent } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as TaskOffer } from "@sps/crm/relations/tasks-to-ecommerce-module-stores-to-products/backend/repository/database";
import { trackRepositoryRead } from "@sps/shared-backend-api";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async openingOffers(eventIds: string[]) {
    await Promise.all(
      [TaskEvent, TaskOffer, Offer].map((table) =>
        trackRepositoryRead(table, this.db),
      ),
    );
    return this.db
      .select({
        eventId: TaskEvent.id,
        offerId: Offer.id,
        productId: Offer.productId,
      })
      .from(TaskEvent)
      .innerJoin(
        TaskOffer,
        and(
          eq(TaskOffer.taskId, TaskEvent.taskId),
          eq(TaskOffer.variant, "opening"),
        ),
      )
      .innerJoin(Offer, eq(Offer.id, TaskOffer.offerId))
      .where(
        and(inArray(TaskEvent.id, eventIds), eq(TaskEvent.kind, "opened")),
      );
  }

  async selectedOffers(eventIds: string[]) {
    await Promise.all(
      [Table, Offer].map((table) => trackRepositoryRead(table, this.db)),
    );
    return this.db
      .select({
        eventId: Table.taskToStageId,
        offerId: Offer.id,
        productId: Offer.productId,
      })
      .from(Table)
      .innerJoin(Offer, eq(Table.ecommerceModuleStoresToProductsId, Offer.id))
      .where(
        and(inArray(Table.taskToStageId, eventIds), eq(Table.variant, "offer")),
      );
  }
  async matchesProduct(offerId: string, productId: string) {
    await trackRepositoryRead(Offer, this.db);
    const [offer] = await this.db
      .select({ id: Offer.id })
      .from(Offer)
      .where(and(eq(Offer.id, offerId), eq(Offer.productId, productId)))
      .limit(1);
    return !!offer;
  }
}
