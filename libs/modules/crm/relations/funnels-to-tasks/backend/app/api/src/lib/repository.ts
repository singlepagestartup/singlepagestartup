import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq } from "drizzle-orm";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.variant === "primary") {
      throw new Error(
        "Conflict error. The executing funnel must remain attached",
      );
    }
    if (action === "restore" && !(await this.primary(record.taskId))) {
      throw new Error("Conflict error. Each task has one executing funnel");
    }
  }

  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
  }

  async lockTask(taskId: string) {
    const [task] = await this.db
      .select({ id: Task.id })
      .from(Task)
      .where(and(activeRecord(Task), eq(Task.id, taskId)))
      .for("update");
    if (!task) {
      throw new Error("Not Found error. Task does not exist");
    }
  }

  async primary(taskId: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    const [row] = await this.db
      .select({ id: Table.funnelId })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.taskId, taskId),
          eq(Table.variant, "primary"),
        ),
      );
    return row;
  }
}
