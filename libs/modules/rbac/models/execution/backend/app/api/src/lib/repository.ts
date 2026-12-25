import "reflect-metadata";
import { injectable, injectFromBase } from "inversify";
import { and, eq, inArray, like, ne, or, sql } from "drizzle-orm";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/execution/backend/repository/database";
import { executionsForMessage } from "@sps/rbac/relations/executions-to-social-module-messages/backend/app/api/src/lib/repository";
import { Table as MessageLink } from "@sps/rbac/relations/executions-to-social-module-messages/backend/repository/database";
import { Table as TaskStageLink } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table as TransactionLink } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockById(id: string) {
    const [record] = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return record;
  }

  async deletionDependency(id: string) {
    await trackRepositoryRead(
      TransactionLink,
      this.db,
      { and: [{ column: "executionId", method: "eq", value: id }] },
      { endpoints: false },
    );
    const [payment] = await this.db
      .select({ id: TransactionLink.id })
      .from(TransactionLink)
      .where(eq(TransactionLink.executionId, id))
      .limit(1);
    if (payment) {
      return "a billing transaction";
    }
    await trackRepositoryRead(
      TaskStageLink,
      this.db,
      { and: [{ column: "executionId", method: "eq", value: id }] },
      { endpoints: false },
    );
    const [stage] = await this.db
      .select({ id: TaskStageLink.id })
      .from(TaskStageLink)
      .where(eq(TaskStageLink.executionId, id))
      .limit(1);
    if (stage) {
      return "a workflow stage";
    }
    await trackRepositoryRead(
      MessageLink,
      this.db,
      { and: [{ column: "executionId", method: "eq", value: id }] },
      { endpoints: false },
    );
    const [message] = await this.db
      .select({ id: MessageLink.id })
      .from(MessageLink)
      .where(eq(MessageLink.executionId, id))
      .limit(1);
    if (message) {
      return "a chat message";
    }
    return undefined;
  }

  async hasUnfinishedOrReplyExecution(eventId: string, messageId?: string) {
    // Completed intermediate steps are reused by their step key on the next preparation.
    await trackRepositoryRead(TaskStageLink, this.db, {
      and: [
        { column: "variant", method: "eq", value: "event" },
        { column: "crmModuleTaskStageId", method: "eq", value: eventId },
      ],
    });
    await trackRepositoryRead(Table, this.db);
    if (messageId) await trackRepositoryRead(MessageLink, this.db);
    const [execution] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .leftJoin(
        TaskStageLink,
        and(
          activeRecord(TaskStageLink),
          eq(Table.id, TaskStageLink.executionId),
          eq(TaskStageLink.variant, "event"),
        ),
      )
      .where(
        and(
          activeRecord(Table),
          messageId
            ? inArray(Table.id, executionsForMessage(messageId))
            : eq(TaskStageLink.crmModuleTaskStageId, eventId),
          or(
            ne(Table.state, "delivered"),
            eq(Table.stepKey, "reply"),
            like(Table.stepKey, "stage-entry:%:reply"),
          ),
        ),
      )
      .limit(1);
    return Boolean(execution);
  }

  async atomic<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const run = async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"rbac.work:" + key}))`,
      );
      return operation();
    };
    return withConsistencyTransaction(this.db, run);
  }
}
