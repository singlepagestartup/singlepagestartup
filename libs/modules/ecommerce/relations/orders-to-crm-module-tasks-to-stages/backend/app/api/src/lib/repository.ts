import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/backend/repository/database";

import { eq, and, inArray } from "drizzle-orm";
import { Table as TaskEvent } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as TaskOrder } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/repository/database";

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
          activeRecord(TaskOrder),
          eq(TaskOrder.taskId, TaskEvent.taskId),
          eq(TaskOrder.variant, "opening"),
        ),
      )
      .where(
        and(
          activeRecord(TaskEvent),
          inArray(TaskEvent.id, eventIds),
          eq(TaskEvent.kind, "opened"),
        ),
      );
  }
}
