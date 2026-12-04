import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-orders/backend/repository/database";

import { eq, and, inArray, sql } from "drizzle-orm";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as TaskEvent } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as EvidenceTask } from "@sps/crm/relations/tasks-to-tasks-to-stages/backend/repository/database";
import { trackRepositoryRead } from "@sps/shared-backend-api";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async ordersFromOpeningEvents(eventIds: string[]) {
    await Promise.all(
      [Table, TaskEvent, EvidenceTask].map((table) =>
        trackRepositoryRead(table, this.db),
      ),
    );
    return this.db
      .select({
        eventId: EvidenceTask.taskToStageId,
        orderId: Table.ecommerceModuleOrderId,
      })
      .from(EvidenceTask)
      .innerJoin(
        TaskEvent,
        and(
          eq(TaskEvent.taskId, EvidenceTask.taskId),
          eq(TaskEvent.kind, "opened"),
          eq(TaskEvent.variant, "history"),
        ),
      )
      .innerJoin(
        Table,
        and(eq(Table.taskToStageId, TaskEvent.id), eq(Table.variant, "order")),
      )
      .where(
        and(
          inArray(EvidenceTask.taskToStageId, eventIds),
          inArray(EvidenceTask.variant, ["evidence", "evidence-cause"]),
        ),
      );
  }
  async resolvePaidEvidence(orderIds: string[]) {
    const ids = new Map<string, string>();
    if (!orderIds.length) return ids;
    await trackRepositoryRead(Order, this.db);
    const orders = await this.db
      .select({
        id: Order.id,
        paymentId: sql<
          string | null
        >`coalesce(${Order.fulfillmentWork} #>> '{paid,transactionId}', ${Order.fulfillmentWork} #>> '{paid,paymentIntentId}')`,
      })
      .from(Order)
      .where(inArray(Order.id, orderIds));
    for (const { id, paymentId } of orders) {
      if (paymentId) ids.set(id, paymentId);
    }
    return ids;
  }
}
