import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq } from "drizzle-orm";
import {
  activeRecord,
  DatabaseRepository,
  type IReadProjection,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async replacePrimaryFunnel(taskId: string, fromId: string, toId: string) {
    const [link] = await this.db
      .update(Table)
      .set({ funnelId: toId })
      .where(
        and(
          activeRecord(Table),
          this.writeScope,
          eq(Table.taskId, taskId),
          eq(Table.funnelId, fromId),
          eq(Table.variant, "primary"),
        ),
      )
      .returning({ id: Table.id });
    if (!link) {
      throw new Error("Conflict error. The executing funnel has changed");
    }
  }

  assignmentReferences(alias: string) {
    return this.scopedProjection(
      alias,
      undefined,
      true,
      null,
    ) as unknown as IReadProjection<typeof Table.$inferSelect>;
  }

  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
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
