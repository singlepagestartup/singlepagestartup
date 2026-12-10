import "reflect-metadata";
import { injectable, injectFromBase } from "inversify";
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  like,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import {
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/execution/backend/repository/database";
import { Table as CrmTaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as FileStorageFile } from "@sps/file-storage/models/file/backend/repository/database";
import { executionsForMessage } from "@sps/rbac/relations/executions-to-social-module-messages/backend/app/api/src/lib/repository";
import { Table as MessageLink } from "@sps/rbac/relations/executions-to-social-module-messages/backend/repository/database";
import { Table as TaskStageLink } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table as TransactionLink } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/repository/database";
import { Table as SubjectExecution } from "@sps/rbac/relations/subjects-to-executions/backend/repository/database";

export interface IProviderOperationsForTaskScope {
  taskId: string;
  executorSubjectId: string;
  before: Date;
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockAdminRecord(id: string) {
    const [record] = await this.db
      .select()
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
    return record;
  }

  async adminDeletionDependency(id: string) {
    const [payment] = await this.db
      .select({ id: TransactionLink.id })
      .from(TransactionLink)
      .where(eq(TransactionLink.executionId, id))
      .limit(1);
    if (payment) {
      return "a billing transaction";
    }
    const [stage] = await this.db
      .select({ id: TaskStageLink.id })
      .from(TaskStageLink)
      .where(eq(TaskStageLink.executionId, id))
      .limit(1);
    if (stage) {
      return "a workflow stage";
    }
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

  async latestProviderOperationsForTask(
    input: IProviderOperationsForTaskScope,
  ) {
    await trackRepositoryRead(CrmTaskStage, this.db, {
      and: [{ column: "taskId", method: "eq", value: input.taskId }],
    });
    await trackRepositoryRead(TaskStageLink, this.db);
    await trackRepositoryRead(SubjectExecution, this.db, {
      and: [
        { column: "subjectId", method: "eq", value: input.executorSubjectId },
      ],
    });
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(FileStorageFile, this.db);
    const operation = sql<string>`regexp_replace(
      regexp_replace(${Table.stepKey}, '^stage-entry:[0-9]+:', ''),
      '^mcp-tools-[0-9]+$', 'mcp-tools'
    )`;
    const originalFileId = sql<string>`case
      when (${Table.result} #>> '{artifact,originalFileId}') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then (${Table.result} #>> '{artifact,originalFileId}')::uuid
    end`;
    const artifactMediaType = sql<string | null>`case
      when lower(${FileStorageFile.mimeType}) ~ '^[a-z0-9.+-]{1,63}/[a-z0-9.+-]{1,63}$'
      then lower(${FileStorageFile.mimeType})
    end`;
    const latest = this.db
      .selectDistinctOn([Table.capability, operation, artifactMediaType], {
        capability: Table.capability,
        operation: operation.as("operation"),
        artifactMediaType: artifactMediaType.as("artifact_media_type"),
        provider: Table.provider,
        model: Table.model,
        state: Table.state,
        createdAt: Table.createdAt,
        id: Table.id,
      })
      .from(Table)
      .innerJoin(TaskStageLink, eq(TaskStageLink.executionId, Table.id))
      .innerJoin(
        CrmTaskStage,
        eq(CrmTaskStage.id, TaskStageLink.crmModuleTaskStageId),
      )
      .innerJoin(SubjectExecution, eq(SubjectExecution.executionId, Table.id))
      .leftJoin(FileStorageFile, eq(FileStorageFile.id, originalFileId))
      .where(
        and(
          eq(CrmTaskStage.taskId, input.taskId),
          ne(CrmTaskStage.variant, "history"),
          eq(TaskStageLink.variant, "origin-stage"),
          eq(SubjectExecution.subjectId, input.executorSubjectId),
          eq(SubjectExecution.variant, "executor"),
          eq(SubjectExecution.origin, true),
          isNotNull(Table.providerRequestId),
          lt(Table.createdAt, input.before),
          sql`${operation} ~ '^[a-z][a-z0-9-]{0,63}$'`,
          sql`${Table.model} ~ '^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,255}$'`,
        ),
      )
      .orderBy(
        Table.capability,
        operation,
        artifactMediaType,
        desc(Table.createdAt),
        desc(Table.id),
      )
      .as("latest_provider_operations");
    // Keep a representative record for each capability and output before
    // filling the remaining prompt budget with newer named operations.
    const capabilityRank = sql`row_number() over (
      partition by ${latest.capability}, ${latest.artifactMediaType}
      order by ${latest.createdAt} desc, ${latest.id} desc
    )`;
    return this.db
      .select({
        capability: latest.capability,
        operation: latest.operation,
        artifactMediaType: latest.artifactMediaType,
        provider: latest.provider,
        model: latest.model,
        state: latest.state,
      })
      .from(latest)
      .orderBy(capabilityRank, desc(latest.createdAt), desc(latest.id))
      .limit(24);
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
          eq(Table.id, TaskStageLink.executionId),
          eq(TaskStageLink.variant, "event"),
        ),
      )
      .where(
        and(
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
