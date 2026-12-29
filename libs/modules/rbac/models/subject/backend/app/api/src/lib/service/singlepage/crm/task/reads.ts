import type { Service as Subject } from "../../index";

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

export interface IProviderOperationsForTaskScope {
  taskId: string;
  executorSubjectId: string;
  before: Date;
}

export class Service {
  private readonly sources;
  constructor(protected readonly subject: Subject) {
    this.sources = {
      storedFile: subject.modules.fileStorage.file.mediaTypeProjection(
        "stored_file_records",
      ),
      subjectTask: subject.module.subjectsToCrmModuleTasks.readProjection(
        "subject_task_records",
      ),
      crmTaskStage: subject.modules.crm.tasksToStages.readProjection(
        "crm_task_stage_records",
      ),
      subjectExecution: subject.workParticipants.readProjection(
        "subject_execution_records",
      ),
      taskStageLink: subject.executionStages.readProjection(
        "task_stage_link_records",
      ),
      crmTask: subject.modules.crm.task.readProjection("crm_task_records"),
      subjectProfile:
        subject.module.subjectsToSocialModuleProfiles.readProjection(
          "subject_profile_records",
        ),
      message: subject.modules.social.message.readProjection("message_records"),
      profileChat: subject.modules.social.profilesToChats.readProjection(
        "profile_chat_records",
      ),
      chatThread: subject.modules.social.chatsToThreads.readProjection(
        "chat_thread_records",
      ),
      threadTask: subject.modules.social.threadsToCrmModuleTasks.readProjection(
        "thread_task_records",
      ),
      chatMessage: subject.modules.social.chatsToMessages.readProjection(
        "chat_message_records",
      ),
      threadMessage: subject.modules.social.threadsToMessages.readProjection(
        "thread_message_records",
      ),
      profileMessage: subject.modules.social.profilesToMessages.readProjection(
        "profile_message_records",
      ),
      broadcastChannel: subject.modules.broadcast.channel.readProjection(
        "broadcast_channel_records",
      ),
      delivery:
        subject.modules.broadcast.channelsToMessages.deliveryProjection(
          "delivery_records",
        ),
    };
  }

  async latestProviderOperationsForTask(
    input: IProviderOperationsForTaskScope,
  ) {
    await this.sources.crmTaskStage.track({
      and: [{ column: "taskId", method: "eq", value: input.taskId }],
    });
    await this.sources.taskStageLink.track();
    await this.sources.subjectExecution.track({
      and: [
        { column: "subjectId", method: "eq", value: input.executorSubjectId },
      ],
    });
    const execution = (await this.subject.workExecutions()).readProjection(
      "execution_records",
    );
    await execution.track();
    await this.sources.storedFile.track();
    const operation = sql<string>`regexp_replace(
      regexp_replace(${execution.records.stepKey}, '^stage-entry:[0-9]+:', ''),
      '^mcp-tools-[0-9]+$', 'mcp-tools'
    )`;
    const originalFileId = sql<string>`case
      when (${execution.records.result} #>> '{artifact,originalFileId}') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then (${execution.records.result} #>> '{artifact,originalFileId}')::uuid
    end`;
    const artifactMediaType = sql<string | null>`case
      when lower(${this.sources.storedFile.records.mimeType}) ~ '^[a-z0-9.+-]{1,63}/[a-z0-9.+-]{1,63}$'
      then lower(${this.sources.storedFile.records.mimeType})
    end`;
    const latest = this.subject.readQueries
      .selectDistinctOn(
        [execution.records.capability, operation, artifactMediaType],
        {
          capability: execution.records.capability,
          operation: operation.as("operation"),
          artifactMediaType: artifactMediaType.as("artifact_media_type"),
          provider: execution.records.provider,
          model: execution.records.model,
          state: execution.records.state,
          createdAt: execution.records.createdAt,
          id: execution.records.id,
        },
      )
      .from(execution.records)
      .innerJoin(
        this.sources.taskStageLink.records,
        and(
          eq(
            this.sources.taskStageLink.records.executionId,
            execution.records.id,
          ),
        ),
      )
      .innerJoin(
        this.sources.crmTaskStage.records,
        and(
          eq(
            this.sources.crmTaskStage.records.id,
            this.sources.taskStageLink.records.crmModuleTaskStageId,
          ),
        ),
      )
      .innerJoin(
        this.sources.subjectExecution.records,
        and(
          eq(
            this.sources.subjectExecution.records.executionId,
            execution.records.id,
          ),
        ),
      )
      .leftJoin(
        this.sources.storedFile.records,
        and(eq(this.sources.storedFile.records.id, originalFileId)),
      )
      .where(
        and(
          eq(this.sources.crmTaskStage.records.taskId, input.taskId),
          ne(this.sources.crmTaskStage.records.variant, "history"),
          eq(this.sources.taskStageLink.records.variant, "origin-stage"),
          eq(
            this.sources.subjectExecution.records.subjectId,
            input.executorSubjectId,
          ),
          eq(this.sources.subjectExecution.records.variant, "executor"),
          eq(this.sources.subjectExecution.records.origin, true),
          isNotNull(execution.records.providerRequestId),
          lt(execution.records.createdAt, input.before),
          sql`${operation} ~ '^[a-z][a-z0-9-]{0,63}$'`,
          sql`${execution.records.model} ~ '^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,255}$'`,
        ),
      )
      .orderBy(
        execution.records.capability,
        operation,
        artifactMediaType,
        desc(execution.records.createdAt),
        desc(execution.records.id),
      )
      .as("latest_provider_operations");
    // Keep a representative record for each capability and output before
    // filling the remaining prompt budget with newer named operations.
    const capabilityRank = sql`row_number() over (
      partition by ${latest.capability}, ${latest.artifactMediaType}
      order by ${latest.createdAt} desc, ${latest.id} desc
    )`;
    return this.subject.readQueries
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
      this.sources.subjectTask.track(subjectFilter),
      this.sources.subjectProfile.track(subjectFilter),
      this.sources.profileChat.track(),
      this.sources.chatThread.track(),
      this.sources.threadTask.track(),
      this.sources.crmTask.track(),
    ]);
    const assigned = this.subject.readQueries
      .select({ id: this.sources.subjectTask.records.crmModuleTaskId })
      .from(this.sources.subjectTask.records)
      .innerJoin(
        this.sources.crmTask.records,
        and(
          eq(
            this.sources.crmTask.records.id,
            this.sources.subjectTask.records.crmModuleTaskId,
          ),
        ),
      )
      .where(
        and(
          eq(this.sources.subjectTask.records.subjectId, subjectId),
          eq(this.sources.subjectTask.records.variant, "active"),
          eq(this.sources.crmTask.records.assigneeKind, "human"),
        ),
      );
    const invited = this.subject.readQueries
      .select({ id: this.sources.threadTask.records.crmModuleTaskId })
      .from(this.sources.subjectProfile.records)
      .innerJoin(
        this.sources.profileChat.records,
        and(
          eq(
            this.sources.profileChat.records.profileId,
            this.sources.subjectProfile.records.socialModuleProfileId,
          ),
        ),
      )
      .innerJoin(
        this.sources.chatThread.records,
        eq(
          this.sources.chatThread.records.chatId,
          this.sources.profileChat.records.chatId,
        ),
      )
      .innerJoin(
        this.sources.threadTask.records,
        and(
          eq(
            this.sources.threadTask.records.threadId,
            this.sources.chatThread.records.threadId,
          ),
        ),
      )
      .where(
        and(
          eq(this.sources.subjectProfile.records.subjectId, subjectId),
          eq(this.sources.subjectProfile.records.variant, "default"),
          eq(this.sources.profileChat.records.variant, "participant"),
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
    await this.sources.subjectTask.track({
      and: [{ column: "crmModuleTaskId", method: "eq", value: taskId }],
    });
    const [active] = await this.subject.readQueries
      .select({ id: this.sources.subjectTask.records.id })
      .from(this.sources.subjectTask.records)
      .where(
        and(
          eq(this.sources.subjectTask.records.crmModuleTaskId, taskId),
          eq(this.sources.subjectTask.records.subjectId, subjectId),
          eq(this.sources.subjectTask.records.variant, "active"),
          sql`${this.sources.subjectTask.records.updatedAt} <= ${publishedAt}::timestamp`,
        ),
      )
      .limit(1);
    return Boolean(active);
  }

  private async trackCustomerMessages(taskIds: string[], customerId: string) {
    await Promise.all([
      this.sources.threadTask.track({
        and: [{ column: "crmModuleTaskId", method: "inArray", value: taskIds }],
      }),
      this.sources.subjectProfile.track({
        and: [{ column: "subjectId", method: "eq", value: customerId }],
      }),
      this.sources.threadMessage.track(),
      this.sources.message.track(),
      this.sources.profileMessage.track(),
    ]);
  }

  private async trackDelivery() {
    await Promise.all([
      this.sources.delivery.track(),
      this.sources.broadcastChannel.track(),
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
    // this.sources.delivery.records.createdAt is stamped by PostgreSQL when Social publishes. A supplied
    // display timestamp cannot backdate a message into a previous waiting period.
    return this.subject.readQueries
      .selectDistinct({ id: this.sources.message.records.id })
      .from(this.sources.threadTask.records)
      .innerJoin(
        this.sources.threadMessage.records,
        and(
          eq(
            this.sources.threadMessage.records.threadId,
            this.sources.threadTask.records.threadId,
          ),
        ),
      )
      .innerJoin(
        this.sources.message.records,
        and(
          eq(
            this.sources.message.records.id,
            this.sources.threadMessage.records.messageId,
          ),
        ),
      )
      .innerJoin(
        this.sources.profileMessage.records,
        and(
          eq(
            this.sources.profileMessage.records.messageId,
            this.sources.message.records.id,
          ),
          eq(this.sources.profileMessage.records.variant, "default"),
        ),
      )
      .innerJoin(
        this.sources.subjectProfile.records,
        and(
          eq(
            this.sources.subjectProfile.records.socialModuleProfileId,
            this.sources.profileMessage.records.profileId,
          ),
          eq(this.sources.subjectProfile.records.subjectId, customerId),
          inArray(this.sources.subjectProfile.records.variant, [
            "default",
            "telegram",
          ]),
        ),
      )
      .innerJoin(
        this.sources.delivery.records,
        and(
          sql`${this.sources.delivery.records.deliveryKey} = ${this.sources.message.records.id}::text`,
        ),
      )
      .innerJoin(
        this.sources.broadcastChannel.records,
        and(
          eq(
            this.sources.broadcastChannel.records.id,
            this.sources.delivery.records.channelId,
          ),
        ),
      )
      .where(
        and(
          eq(this.sources.threadTask.records.crmModuleTaskId, taskId),
          eq(this.sources.message.records.variant, "customer-work"),
          isNull(this.sources.message.records.workReplyKey),
          eq(
            this.sources.broadcastChannel.records.slug,
            "rbac-social-message-delivery",
          ),
          isNull(this.sources.delivery.records.finishedAt),
          sql`${this.sources.delivery.records.createdAt} >= ${since.toISOString()}::timestamptz`,
          sql`${this.sources.delivery.records.createdAt} < ${before.toISOString()}::timestamptz`,
          messageId
            ? eq(this.sources.message.records.id, messageId)
            : undefined,
        ),
      );
  }

  async earlierWorkMessages(
    threadId: string,
    messageId: string,
    profileId: string,
  ) {
    await this.trackDelivery();
    await this.sources.threadMessage.track({
      and: [{ column: "threadId", method: "eq", value: threadId }],
    });
    await this.sources.profileMessage.track({
      and: [{ column: "profileId", method: "eq", value: profileId }],
    });
    await this.sources.message.track();
    return this.subject.readQueries
      .select({ id: this.sources.message.records.id })
      .from(this.sources.threadMessage.records)
      .innerJoin(
        this.sources.message.records,
        and(
          eq(
            this.sources.message.records.id,
            this.sources.threadMessage.records.messageId,
          ),
        ),
      )
      .innerJoin(
        this.sources.delivery.records,
        and(
          sql`${this.sources.delivery.records.deliveryKey} = ${this.sources.message.records.id}::text`,
        ),
      )
      .innerJoin(
        this.sources.broadcastChannel.records,
        and(
          eq(
            this.sources.broadcastChannel.records.id,
            this.sources.delivery.records.channelId,
          ),
        ),
      )
      .where(
        and(
          eq(this.sources.threadMessage.records.threadId, threadId),
          eq(this.sources.message.records.variant, "customer-work"),
          isNull(this.sources.message.records.workReplyKey),
          eq(
            this.sources.broadcastChannel.records.slug,
            "rbac-social-message-delivery",
          ),
          isNull(this.sources.delivery.records.finishedAt),
          sql`(${this.sources.threadMessage.records.orderIndex}, ${this.sources.threadMessage.records.createdAt}, ${this.sources.threadMessage.records.id}) < (
          SELECT ${this.sources.threadMessage.records.orderIndex}, ${this.sources.threadMessage.records.createdAt}, ${this.sources.threadMessage.records.id}
          FROM ${this.sources.threadMessage.records} WHERE ${this.sources.threadMessage.records.threadId} = ${threadId} AND ${this.sources.threadMessage.records.messageId} = ${messageId}
          ORDER BY ${this.sources.threadMessage.records.orderIndex}, ${this.sources.threadMessage.records.createdAt}, ${this.sources.threadMessage.records.id} LIMIT 1)`,
          notExists(
            this.subject.readQueries
              .select({ id: this.sources.profileMessage.records.id })
              .from(this.sources.profileMessage.records)
              .where(
                and(
                  eq(
                    this.sources.profileMessage.records.messageId,
                    this.sources.message.records.id,
                  ),
                  eq(this.sources.profileMessage.records.profileId, profileId),
                  eq(this.sources.profileMessage.records.variant, "read"),
                ),
              ),
          ),
        ),
      )
      .orderBy(
        this.sources.threadMessage.records.orderIndex,
        this.sources.threadMessage.records.createdAt,
        this.sources.threadMessage.records.id,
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
    return this.subject.readQueries
      .selectDistinct({
        id: this.sources.message.records.id,
        createdAt: this.sources.message.records.createdAt,
      })
      .from(this.sources.threadTask.records)
      .innerJoin(
        this.sources.threadMessage.records,
        and(
          eq(
            this.sources.threadMessage.records.threadId,
            this.sources.threadTask.records.threadId,
          ),
        ),
      )
      .innerJoin(
        this.sources.message.records,
        and(
          eq(
            this.sources.message.records.id,
            this.sources.threadMessage.records.messageId,
          ),
        ),
      )
      .innerJoin(
        this.sources.profileMessage.records,
        and(
          eq(
            this.sources.profileMessage.records.messageId,
            this.sources.message.records.id,
          ),
        ),
      )
      .innerJoin(
        this.sources.subjectProfile.records,
        and(
          eq(
            this.sources.subjectProfile.records.socialModuleProfileId,
            this.sources.profileMessage.records.profileId,
          ),
        ),
      )
      .where(
        and(
          inArray(this.sources.threadTask.records.crmModuleTaskId, taskIds),
          eq(this.sources.message.records.variant, "customer-work"),
          isNull(this.sources.message.records.workReplyKey),
          eq(this.sources.profileMessage.records.variant, "default"),
          eq(this.sources.subjectProfile.records.subjectId, customerId),
          inArray(this.sources.subjectProfile.records.variant, [
            "default",
            "telegram",
          ]),
          sql`${this.sources.message.records.createdAt} >= ${since.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(desc(this.sources.message.records.createdAt))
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
      this.sources.threadMessage.track({
        and: [{ column: "threadId", method: "eq", value: threadId }],
      }),
      this.sources.chatMessage.track({
        and: [{ column: "chatId", method: "eq", value: chatId }],
      }),
      this.sources.message.track(),
      this.sources.profileMessage.track(),
    ]);
    if (!through && !messageId) {
      throw new Error("Validation error. A conversation boundary is required");
    }
    const boundary = messageId
      ? sql`(${this.sources.threadMessage.records.orderIndex}, ${this.sources.threadMessage.records.createdAt}, ${this.sources.threadMessage.records.id}) <= (
          SELECT ${this.sources.threadMessage.records.orderIndex}, ${this.sources.threadMessage.records.createdAt}, ${this.sources.threadMessage.records.id}
          FROM ${this.sources.threadMessage.records} WHERE ${this.sources.threadMessage.records.threadId} = ${threadId}
            AND ${this.sources.threadMessage.records.messageId} = ${messageId}
          ORDER BY ${this.sources.threadMessage.records.orderIndex}, ${this.sources.threadMessage.records.createdAt}, ${this.sources.threadMessage.records.id} LIMIT 1)`
      : sql`${this.sources.threadMessage.records.createdAt} <= ${through!.toISOString()}::timestamptz`;
    return this.subject.readQueries
      .select({
        message: this.sources.message.records._.selectedFields,
        linkedAt: this.sources.threadMessage.records.createdAt,
        profileId: sql<string | null>`(
          SELECT min(${this.sources.profileMessage.records.profileId}::text) FROM ${this.sources.profileMessage.records}
          WHERE ${this.sources.profileMessage.records.messageId} = ${this.sources.message.records.id} AND ${this.sources.profileMessage.records.variant} = 'default'
          HAVING count(DISTINCT ${this.sources.profileMessage.records.profileId}) = 1)`,
      })
      .from(this.sources.threadMessage.records)
      .innerJoin(
        this.sources.message.records,
        and(
          eq(
            this.sources.message.records.id,
            this.sources.threadMessage.records.messageId,
          ),
        ),
      )
      .where(
        and(
          eq(this.sources.threadMessage.records.threadId, threadId),
          eq(this.sources.message.records.variant, "customer-work"),
          boundary,
          exists(
            this.subject.readQueries
              .select({ id: this.sources.chatMessage.records.id })
              .from(this.sources.chatMessage.records)
              .where(
                and(
                  eq(this.sources.chatMessage.records.chatId, chatId),
                  eq(
                    this.sources.chatMessage.records.messageId,
                    this.sources.message.records.id,
                  ),
                ),
              ),
          ),
        ),
      )
      .orderBy(
        this.sources.threadMessage.records.orderIndex,
        this.sources.threadMessage.records.createdAt,
        this.sources.threadMessage.records.id,
      );
  }

  async workspaceStaffAuthors(scope: {
    taskId: string;
    chatId: string;
    threadId: string;
  }) {
    const { taskId, chatId, threadId } = scope;
    const variant = "customer-work";
    await this.sources.threadMessage.track({
      and: [{ column: "threadId", method: "eq", value: threadId }],
    });
    await this.sources.chatMessage.track({
      and: [{ column: "chatId", method: "eq", value: chatId }],
    });
    await this.sources.message.track({
      and: [{ column: "variant", method: "eq", value: variant }],
    });
    await this.sources.profileMessage.track();
    const authors = await this.subject.readQueries
      .selectDistinct({
        sourceSystemId: this.sources.message.records.sourceSystemId,
        staffSubjectId: sql<
          string | null
        >`${this.sources.message.records.metadata}->>'customerWorkStaffSubjectId'`,
        profileId: this.sources.profileMessage.records.profileId,
      })
      .from(this.sources.threadMessage.records)
      .innerJoin(
        this.sources.message.records,
        and(
          eq(
            this.sources.message.records.id,
            this.sources.threadMessage.records.messageId,
          ),
        ),
      )
      .innerJoin(
        this.sources.chatMessage.records,
        and(
          eq(
            this.sources.chatMessage.records.messageId,
            this.sources.message.records.id,
          ),
          eq(this.sources.chatMessage.records.chatId, chatId),
        ),
      )
      .innerJoin(
        this.sources.profileMessage.records,
        and(
          eq(
            this.sources.profileMessage.records.messageId,
            this.sources.message.records.id,
          ),
          eq(this.sources.profileMessage.records.variant, "default"),
        ),
      )
      .where(
        and(
          eq(this.sources.threadMessage.records.threadId, threadId),
          eq(this.sources.message.records.variant, variant),
          or(
            sql`${this.sources.message.records.metadata}->>'customerWorkStaffSubjectId' is not null`,
            like(
              this.sources.message.records.sourceSystemId,
              `${CRM_WORKSPACE_STAFF_MESSAGE_PREFIX}${taskId}:%`,
            ),
          ),
        ),
      );
    return authors;
  }
}
