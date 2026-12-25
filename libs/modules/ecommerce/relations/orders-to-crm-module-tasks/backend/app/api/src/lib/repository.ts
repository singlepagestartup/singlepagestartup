import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import {
  Table,
  Table as TaskOrder,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/repository/database";

import { Table as TaskOffer } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks/backend/repository/database";
import { Table as TaskLink } from "@sps/crm/relations/tasks-to-tasks/backend/repository/database";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";

import { and, asc, eq, inArray, sql } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockOrder(storeId: string, orderId: string) {
    const key = `crm:order:${storeId}:${orderId}`;
    await this.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`,
    );
  }

  async commerce(taskIds: string[]) {
    await Promise.all(
      [TaskOrder, TaskOffer, TaskStage, Offer].map((t) =>
        trackRepositoryRead(t, this.db),
      ),
    );
    const [orders, offers, selectionHistory] = await Promise.all([
      this.db
        .select()
        .from(TaskOrder)
        .where(and(activeRecord(TaskOrder), inArray(TaskOrder.taskId, taskIds)))
        .orderBy(asc(TaskOrder.createdAt), asc(TaskOrder.id)),
      this.db
        .select({
          taskId: TaskOffer.taskId,
          offerId: Offer.id,
          productId: Offer.productId,
        })
        .from(TaskOffer)
        .innerJoin(Offer, eq(Offer.id, TaskOffer.offerId))
        .where(and(activeRecord(TaskOffer), inArray(TaskOffer.taskId, taskIds)))
        .orderBy(asc(TaskOffer.createdAt), asc(TaskOffer.id)),
      this.db
        .select({
          id: TaskStage.id,
          taskId: TaskStage.taskId,
          kind: TaskStage.kind,
          detail: TaskStage.detail,
        })
        .from(TaskStage)
        .where(
          and(
            activeRecord(TaskStage),
            inArray(TaskStage.taskId, taskIds),
            inArray(TaskStage.kind, [
              "opened",
              "offer-attached",
              "order-attached",
            ]),
          ),
        )
        .orderBy(asc(TaskStage.revision)),
    ]);
    return { orders, offers, selectionHistory };
  }

  async byCommerce(
    column: "offerId" | "productId" | "orderId",
    values: string[],
  ) {
    if (column === "orderId") {
      await trackRepositoryRead(TaskOrder, this.db);
      return this.db
        .select({ taskId: TaskOrder.taskId })
        .from(TaskOrder)
        .where(
          and(activeRecord(TaskOrder), inArray(TaskOrder.orderId, values)),
        );
    }
    await Promise.all([
      trackRepositoryRead(TaskOffer, this.db),
      trackRepositoryRead(Offer, this.db),
    ]);
    return this.db
      .select({ taskId: TaskOffer.taskId })
      .from(TaskOffer)
      .innerJoin(Offer, eq(Offer.id, TaskOffer.offerId))
      .where(
        and(
          activeRecord(TaskOffer),
          inArray(column === "productId" ? Offer.productId : Offer.id, values),
        ),
      );
  }

  async consultationForOrderTask(
    orderTaskId: string,
    consultationTaskId: string,
    orderId: string,
  ) {
    await Promise.all([
      trackRepositoryRead(TaskLink, this.db),
      trackRepositoryRead(TaskOrder, this.db),
    ]);
    const [link] = await this.db
      .select({ id: TaskLink.id })
      .from(TaskLink)
      .innerJoin(
        TaskOrder,
        and(activeRecord(TaskOrder), eq(TaskOrder.taskId, TaskLink.taskId)),
      )
      .where(
        and(
          activeRecord(TaskLink),
          eq(TaskLink.taskId, orderTaskId),
          eq(TaskLink.relatedTaskId, consultationTaskId),
          eq(TaskLink.variant, "consultation"),
          eq(TaskOrder.orderId, orderId),
          eq(TaskOrder.variant, "opening"),
        ),
      )
      .limit(1);
    return link;
  }

  async attachOffer(taskId: string, offerId: string) {
    await this.db
      .insert(TaskOffer)
      .values({ taskId, offerId })
      .onConflictDoNothing({ target: [TaskOffer.taskId, TaskOffer.offerId] });
  }

  async attachOrder(taskId: string, orderId: string) {
    await this.db
      .insert(TaskOrder)
      .values({ taskId, orderId })
      .onConflictDoNothing({ target: [TaskOrder.taskId, TaskOrder.orderId] });
  }
}
