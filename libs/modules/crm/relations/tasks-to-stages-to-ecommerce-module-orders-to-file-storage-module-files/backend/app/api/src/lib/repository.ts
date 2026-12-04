import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, inArray } from "drizzle-orm";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-orders-to-file-storage-module-files/backend/repository/database";
import { Table as TaskOrder } from "@sps/crm/relations/tasks-to-ecommerce-module-orders/backend/repository/database";
import { Table as OrderFile } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async orderFile(input: {
    taskId: string;
    orderId?: string;
    fileId: string;
    variant: "result-preview" | "result-original";
  }) {
    await Promise.all(
      [OrderFile, TaskOrder].map((table) =>
        trackRepositoryRead(table, this.db),
      ),
    );
    const [file] = await this.db
      .select({ id: OrderFile.id })
      .from(OrderFile)
      .innerJoin(TaskOrder, eq(TaskOrder.orderId, OrderFile.orderId))
      .where(
        and(
          eq(TaskOrder.taskId, input.taskId),
          eq(OrderFile.fileStorageModuleFileId, input.fileId),
          eq(OrderFile.variant, input.variant),
          input.orderId ? eq(OrderFile.orderId, input.orderId) : undefined,
        ),
      )
      .orderBy(OrderFile.id)
      .limit(1);
    return file?.id;
  }

  async filesForEvents(eventIds: string[]) {
    if (!eventIds.length) return [];
    await Promise.all(
      [Table, OrderFile].map((table) => trackRepositoryRead(table, this.db)),
    );
    return this.db
      .select({
        eventId: Table.taskStageId,
        variant: Table.variant,
        orderId: OrderFile.orderId,
        fileId: OrderFile.fileStorageModuleFileId,
      })
      .from(Table)
      .innerJoin(OrderFile, eq(OrderFile.id, Table.orderFileId))
      .where(inArray(Table.taskStageId, eventIds));
  }
}
