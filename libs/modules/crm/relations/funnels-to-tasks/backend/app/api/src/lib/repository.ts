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
  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
  }

  async lockTask(taskId: string) {
    await trackRepositoryRead(Task, this.db, {
      and: [{ column: "id", method: "eq", value: taskId }],
    });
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
