import { Table as StoredFile } from "@sps/file-storage/models/file/backend/repository/database";
import { activeRecord, trackRepositoryRead } from "@sps/shared-backend-api";
import { Table as SubjectTask } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Table as CrmTaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { Table as SubjectExecution } from "@sps/rbac/relations/subjects-to-executions/backend/repository/database";
import { Table as TaskStageLink } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";
import { Table as CrmTask } from "@sps/crm/models/task/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as ProfileChat } from "@sps/social/relations/profiles-to-chats/backend/repository/database";
import { Table as ChatTask } from "@sps/social/relations/chats-to-crm-module-tasks/backend/repository/database";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { Table as ThreadMessage } from "@sps/social/relations/threads-to-messages/backend/repository/database";
import { Table as ProfileMessage } from "@sps/social/relations/profiles-to-messages/backend/repository/database";
import { Table as BroadcastChannel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as Delivery } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { CRM_WORKSPACE_STAFF_MESSAGE_PREFIX } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import {
  and,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  lt,
  like,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
export interface IProviderOperationsForTaskScope {
  taskId: string;
  executorSubjectId: string;
  before: Date;
}

export class WorkspaceQueries {
  constructor(private readonly db: PostgresJsDatabase<any>) {}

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
    await trackRepositoryRead(Execution, this.db);
    await trackRepositoryRead(StoredFile, this.db);
    const operation = sql<string>`regexp_replace(
      regexp_replace(${Execution.stepKey}, '^stage-entry:[0-9]+:', ''),
      '^mcp-tools-[0-9]+$', 'mcp-tools'
    )`;
    const originalFileId = sql<string>`case
      when (${Execution.result} #>> '{artifact,originalFileId}') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then (${Execution.result} #>> '{artifact,originalFileId}')::uuid
    end`;
    const artifactMediaType = sql<string | null>`case
      when lower(${StoredFile.mimeType}) ~ '^[a-z0-9.+-]{1,63}/[a-z0-9.+-]{1,63}$'
      then lower(${StoredFile.mimeType})
    end`;
    const latest = this.db
      .selectDistinctOn([Execution.capability, operation, artifactMediaType], {
        capability: Execution.capability,
        operation: operation.as("operation"),
        artifactMediaType: artifactMediaType.as("artifact_media_type"),
        provider: Execution.provider,
        model: Execution.model,
        state: Execution.state,
        createdAt: Execution.createdAt,
        id: Execution.id,
      })
      .from(Execution)
      .innerJoin(
        TaskStageLink,
        and(
          activeRecord(TaskStageLink),
          eq(TaskStageLink.executionId, Execution.id),
        ),
      )
      .innerJoin(
        CrmTaskStage,
        and(
          activeRecord(CrmTaskStage),
          eq(CrmTaskStage.id, TaskStageLink.crmModuleTaskStageId),
        ),
      )
      .innerJoin(
        SubjectExecution,
        and(
          activeRecord(SubjectExecution),
          eq(SubjectExecution.executionId, Execution.id),
        ),
      )
      .leftJoin(
        StoredFile,
        and(activeRecord(StoredFile), eq(StoredFile.id, originalFileId)),
      )
      .where(
        and(
          activeRecord(Execution),
          eq(CrmTaskStage.taskId, input.taskId),
          ne(CrmTaskStage.variant, "history"),
          eq(TaskStageLink.variant, "origin-stage"),
          eq(SubjectExecution.subjectId, input.executorSubjectId),
          eq(SubjectExecution.variant, "executor"),
          eq(SubjectExecution.origin, true),
          isNotNull(Execution.providerRequestId),
          lt(Execution.createdAt, input.before),
          sql`${operation} ~ '^[a-z][a-z0-9-]{0,63}$'`,
          sql`${Execution.model} ~ '^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,255}$'`,
        ),
      )
      .orderBy(
        Execution.capability,
        operation,
        artifactMediaType,
        desc(Execution.createdAt),
        desc(Execution.id),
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

  async workspaceStaffTaskIds(subjectId: string) {
    const subjectFilter = {
      and: [{ column: "subjectId", method: "eq" as const, value: subjectId }],
    };
    await Promise.all([
      trackRepositoryRead(SubjectTask, this.db, subjectFilter),
      trackRepositoryRead(SubjectProfile, this.db, subjectFilter),
      trackRepositoryRead(ProfileChat, this.db),
      trackRepositoryRead(ChatTask, this.db),
      trackRepositoryRead(CrmTask, this.db),
    ]);
    const assigned = this.db
      .select({ id: SubjectTask.crmModuleTaskId })
      .from(SubjectTask)
      .innerJoin(
        CrmTask,
        and(activeRecord(CrmTask), eq(CrmTask.id, SubjectTask.crmModuleTaskId)),
      )
      .where(
        and(
          activeRecord(SubjectTask),
          eq(SubjectTask.subjectId, subjectId),
          eq(SubjectTask.variant, "active"),
          eq(CrmTask.assigneeKind, "human"),
        ),
      );
    const invited = this.db
      .select({ id: ChatTask.crmModuleTaskId })
      .from(SubjectProfile)
      .innerJoin(
        ProfileChat,
        and(
          activeRecord(ProfileChat),
          eq(ProfileChat.profileId, SubjectProfile.socialModuleProfileId),
        ),
      )
      .innerJoin(
        ChatTask,
        and(activeRecord(ChatTask), eq(ChatTask.chatId, ProfileChat.chatId)),
      )
      .where(
        and(
          activeRecord(SubjectProfile),
          eq(SubjectProfile.subjectId, subjectId),
          eq(SubjectProfile.variant, "default"),
          eq(ProfileChat.variant, "participant"),
        ),
      );
    const rows = await assigned.union(invited);
    return new Set(rows.map(({ id }) => id));
  }

  async activeAtPublication(
    taskId: string,
    subjectId: string,
    publishedAt: string,
  ) {
    await trackRepositoryRead(SubjectTask, this.db, {
      and: [{ column: "crmModuleTaskId", method: "eq", value: taskId }],
    });
    const [active] = await this.db
      .select({ id: SubjectTask.id })
      .from(SubjectTask)
      .where(
        and(
          activeRecord(SubjectTask),
          eq(SubjectTask.crmModuleTaskId, taskId),
          eq(SubjectTask.subjectId, subjectId),
          eq(SubjectTask.variant, "active"),
          sql`${SubjectTask.updatedAt} <= ${publishedAt}::timestamp`,
        ),
      )
      .limit(1);
    return Boolean(active);
  }

  private async trackCustomerMessages(taskIds: string[], customerId: string) {
    await Promise.all([
      trackRepositoryRead(ChatTask, this.db, {
        and: [{ column: "crmModuleTaskId", method: "inArray", value: taskIds }],
      }),
      trackRepositoryRead(SubjectProfile, this.db, {
        and: [{ column: "subjectId", method: "eq", value: customerId }],
      }),
      trackRepositoryRead(ChatMessage, this.db),
      trackRepositoryRead(Message, this.db),
      trackRepositoryRead(ProfileMessage, this.db),
    ]);
  }

  private async trackDelivery() {
    await Promise.all([
      trackRepositoryRead(Delivery, this.db),
      trackRepositoryRead(BroadcastChannel, this.db),
    ]);
  }

  async customerMessagesWhileWaiting(
    taskId: string,
    customerId: string,
    since: Date,
    before: Date,
    messageId?: string,
  ) {
    await Promise.all([
      this.trackCustomerMessages([taskId], customerId),
      this.trackDelivery(),
    ]);
    // Delivery.createdAt is stamped by PostgreSQL when Social publishes. A supplied
    // display timestamp cannot backdate a message into a previous waiting period.
    return this.db
      .selectDistinct({ id: Message.id })
      .from(ChatTask)
      .innerJoin(
        ChatMessage,
        and(activeRecord(ChatMessage), eq(ChatMessage.chatId, ChatTask.chatId)),
      )
      .innerJoin(
        Message,
        and(activeRecord(Message), eq(Message.id, ChatMessage.messageId)),
      )
      .innerJoin(
        ProfileMessage,
        and(
          activeRecord(ProfileMessage),
          eq(ProfileMessage.messageId, Message.id),
          eq(ProfileMessage.variant, "default"),
        ),
      )
      .innerJoin(
        SubjectProfile,
        and(
          activeRecord(SubjectProfile),
          eq(SubjectProfile.socialModuleProfileId, ProfileMessage.profileId),
          eq(SubjectProfile.subjectId, customerId),
          inArray(SubjectProfile.variant, ["default", "telegram"]),
        ),
      )
      .innerJoin(
        Delivery,
        and(
          activeRecord(Delivery),
          sql`${Delivery.deliveryKey} = ${Message.id}::text`,
        ),
      )
      .innerJoin(
        BroadcastChannel,
        and(
          activeRecord(BroadcastChannel),
          eq(BroadcastChannel.id, Delivery.channelId),
        ),
      )
      .where(
        and(
          activeRecord(ChatTask),
          eq(ChatTask.crmModuleTaskId, taskId),
          eq(Message.variant, "customer-work"),
          isNull(Message.workReplyKey),
          eq(BroadcastChannel.slug, "rbac-social-message-delivery"),
          isNull(Delivery.finishedAt),
          sql`${Delivery.createdAt} >= ${since.toISOString()}::timestamptz`,
          sql`${Delivery.createdAt} < ${before.toISOString()}::timestamptz`,
          messageId ? eq(Message.id, messageId) : undefined,
        ),
      );
  }

  async earlierWorkMessages(
    threadId: string,
    messageId: string,
    profileId: string,
  ) {
    await this.trackDelivery();
    await trackRepositoryRead(ThreadMessage, this.db, {
      and: [{ column: "threadId", method: "eq", value: threadId }],
    });
    await trackRepositoryRead(ProfileMessage, this.db, {
      and: [{ column: "profileId", method: "eq", value: profileId }],
    });
    await trackRepositoryRead(Message, this.db);
    return this.db
      .select({ id: Message.id })
      .from(ThreadMessage)
      .innerJoin(
        Message,
        and(activeRecord(Message), eq(Message.id, ThreadMessage.messageId)),
      )
      .innerJoin(
        Delivery,
        and(
          activeRecord(Delivery),
          sql`${Delivery.deliveryKey} = ${Message.id}::text`,
        ),
      )
      .innerJoin(
        BroadcastChannel,
        and(
          activeRecord(BroadcastChannel),
          eq(BroadcastChannel.id, Delivery.channelId),
        ),
      )
      .where(
        and(
          activeRecord(ThreadMessage),
          eq(ThreadMessage.threadId, threadId),
          eq(Message.variant, "customer-work"),
          isNull(Message.workReplyKey),
          eq(BroadcastChannel.slug, "rbac-social-message-delivery"),
          isNull(Delivery.finishedAt),
          sql`(${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id}) < (
          SELECT ${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id}
          FROM ${ThreadMessage} WHERE ${activeRecord(ThreadMessage)} AND ${ThreadMessage.threadId} = ${threadId} AND ${ThreadMessage.messageId} = ${messageId}
          ORDER BY ${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id} LIMIT 1)`,
          notExists(
            this.db
              .select({ id: ProfileMessage.id })
              .from(ProfileMessage)
              .where(
                and(
                  activeRecord(ProfileMessage),
                  eq(ProfileMessage.messageId, Message.id),
                  eq(ProfileMessage.profileId, profileId),
                  eq(ProfileMessage.variant, "read"),
                ),
              ),
          ),
        ),
      )
      .orderBy(
        ThreadMessage.orderIndex,
        ThreadMessage.createdAt,
        ThreadMessage.id,
      );
  }

  async recentConsultationMessages(
    taskIds: string[],
    customerId: string,
    since: Date,
    limit: number,
  ) {
    if (!taskIds.length) return [];
    await this.trackCustomerMessages(taskIds, customerId);
    return this.db
      .selectDistinct({ id: Message.id, createdAt: Message.createdAt })
      .from(ChatTask)
      .innerJoin(
        ChatMessage,
        and(activeRecord(ChatMessage), eq(ChatMessage.chatId, ChatTask.chatId)),
      )
      .innerJoin(
        Message,
        and(activeRecord(Message), eq(Message.id, ChatMessage.messageId)),
      )
      .innerJoin(
        ProfileMessage,
        and(
          activeRecord(ProfileMessage),
          eq(ProfileMessage.messageId, Message.id),
        ),
      )
      .innerJoin(
        SubjectProfile,
        and(
          activeRecord(SubjectProfile),
          eq(SubjectProfile.socialModuleProfileId, ProfileMessage.profileId),
        ),
      )
      .where(
        and(
          activeRecord(ChatTask),
          inArray(ChatTask.crmModuleTaskId, taskIds),
          eq(Message.variant, "customer-work"),
          isNull(Message.workReplyKey),
          eq(ProfileMessage.variant, "default"),
          eq(SubjectProfile.subjectId, customerId),
          inArray(SubjectProfile.variant, ["default", "telegram"]),
          sql`${Message.createdAt} >= ${since.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(desc(Message.createdAt))
      .limit(limit);
  }

  async workConversationHistory(scope: {
    chatId: string;
    threadId: string;
    messageId?: string;
    through?: Date;
  }) {
    const { chatId, threadId, messageId, through } = scope;
    await Promise.all([
      trackRepositoryRead(ThreadMessage, this.db, {
        and: [{ column: "threadId", method: "eq", value: threadId }],
      }),
      trackRepositoryRead(ChatMessage, this.db, {
        and: [{ column: "chatId", method: "eq", value: chatId }],
      }),
      trackRepositoryRead(Message, this.db),
      trackRepositoryRead(ProfileMessage, this.db),
    ]);
    if (!through && !messageId) {
      throw new Error("Validation error. A conversation boundary is required");
    }
    const boundary = messageId
      ? sql`(${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id}) <= (
          SELECT ${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id}
          FROM ${ThreadMessage} WHERE ${activeRecord(ThreadMessage)} AND ${ThreadMessage.threadId} = ${threadId}
            AND ${ThreadMessage.messageId} = ${messageId}
          ORDER BY ${ThreadMessage.orderIndex}, ${ThreadMessage.createdAt}, ${ThreadMessage.id} LIMIT 1)`
      : sql`${ThreadMessage.createdAt} <= ${through!.toISOString()}::timestamptz`;
    return this.db
      .select({
        message: Message,
        linkedAt: ThreadMessage.createdAt,
        profileId: sql<string | null>`(
          SELECT min(${ProfileMessage.profileId}::text) FROM ${ProfileMessage}
          WHERE ${activeRecord(ProfileMessage)} AND ${ProfileMessage.messageId} = ${Message.id} AND ${ProfileMessage.variant} = 'default'
          HAVING count(DISTINCT ${ProfileMessage.profileId}) = 1)`,
      })
      .from(ThreadMessage)
      .innerJoin(
        Message,
        and(activeRecord(Message), eq(Message.id, ThreadMessage.messageId)),
      )
      .where(
        and(
          activeRecord(ThreadMessage),
          eq(ThreadMessage.threadId, threadId),
          eq(Message.variant, "customer-work"),
          boundary,
          exists(
            this.db
              .select({ id: ChatMessage.id })
              .from(ChatMessage)
              .where(
                and(
                  activeRecord(ChatMessage),
                  eq(ChatMessage.chatId, chatId),
                  eq(ChatMessage.messageId, Message.id),
                ),
              ),
          ),
        ),
      )
      .orderBy(
        ThreadMessage.orderIndex,
        ThreadMessage.createdAt,
        ThreadMessage.id,
      );
  }

  async workspaceStaffAuthors(scope: {
    taskId: string;
    chatId: string;
    threadId: string;
  }) {
    const { taskId, chatId, threadId } = scope;
    const variant = "customer-work";
    await trackRepositoryRead(ThreadMessage, this.db, {
      and: [{ column: "threadId", method: "eq", value: threadId }],
    });
    await trackRepositoryRead(ChatMessage, this.db, {
      and: [{ column: "chatId", method: "eq", value: chatId }],
    });
    await trackRepositoryRead(Message, this.db, {
      and: [{ column: "variant", method: "eq", value: variant }],
    });
    await trackRepositoryRead(ProfileMessage, this.db);
    const authors = await this.db
      .selectDistinct({
        sourceSystemId: Message.sourceSystemId,
        staffSubjectId: sql<
          string | null
        >`${Message.metadata}->>'customerWorkStaffSubjectId'`,
        profileId: ProfileMessage.profileId,
      })
      .from(ThreadMessage)
      .innerJoin(
        Message,
        and(activeRecord(Message), eq(Message.id, ThreadMessage.messageId)),
      )
      .innerJoin(
        ChatMessage,
        and(
          activeRecord(ChatMessage),
          eq(ChatMessage.messageId, Message.id),
          eq(ChatMessage.chatId, chatId),
        ),
      )
      .innerJoin(
        ProfileMessage,
        and(
          activeRecord(ProfileMessage),
          eq(ProfileMessage.messageId, Message.id),
          eq(ProfileMessage.variant, "default"),
        ),
      )
      .where(
        and(
          activeRecord(ThreadMessage),
          eq(ThreadMessage.threadId, threadId),
          eq(Message.variant, variant),
          or(
            sql`${Message.metadata}->>'customerWorkStaffSubjectId' is not null`,
            like(
              Message.sourceSystemId,
              `${CRM_WORKSPACE_STAFF_MESSAGE_PREFIX}${taskId}:%`,
            ),
          ),
        ),
      );
    return authors;
  }
}
