import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-orders/backend/repository/database";

import { eq, and, inArray } from "drizzle-orm";
import { Table as TaskEvent } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as TaskOrder } from "@sps/crm/relations/tasks-to-ecommerce-module-orders/backend/repository/database";
import { trackRepositoryRead } from "@sps/shared-backend-api";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async openingOrders(eventIds: string[]) {
    await Promise.all(
      [TaskEvent, TaskOrder].map((table) =>
        trackRepositoryRead(table, this.db),
      ),
    );
    return this.db
      .select({ eventId: TaskEvent.id, orderId: TaskOrder.orderId })
      .from(TaskEvent)
      .innerJoin(
        TaskOrder,
        and(
          eq(TaskOrder.taskId, TaskEvent.taskId),
          eq(TaskOrder.variant, "opening"),
        ),
      )
      .where(
        and(inArray(TaskEvent.id, eventIds), eq(TaskEvent.kind, "opened")),
      );
  }
}
