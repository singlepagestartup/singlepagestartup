import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, inArray } from "drizzle-orm";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table as TaskOrder } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/repository/database";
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
      .innerJoin(
        TaskOrder,
        and(activeRecord(TaskOrder), eq(TaskOrder.orderId, OrderFile.orderId)),
      )
      .where(
        and(
          activeRecord(OrderFile),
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
      .where(and(activeRecord(Table), inArray(Table.taskStageId, eventIds)));
  }
}
