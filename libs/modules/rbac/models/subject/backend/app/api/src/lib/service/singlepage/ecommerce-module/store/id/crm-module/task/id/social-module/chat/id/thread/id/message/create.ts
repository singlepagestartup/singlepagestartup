import type {
  ICrmWorkspaceThreadMessage,
  ICrmWorkspaceThreadQuery,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import { canDiscussCompletedOrder } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../../../../../../../../../index";
import { Service as SocialMessages } from "../../../../../../../../../../../../../startup/social-module/chat/messages";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    scope: ICrmWorkspaceThreadQuery,
    message: ICrmWorkspaceThreadMessage,
  ) {
    const reply = await this.subject.repository.withSubjectLock(
      { subjectId: actorId },
      () =>
        this.subject.modules.crm.task.withTask(scope, async (task) => {
          const { canManageTasks } = await this.subject.storeAccess.taskAccess(
            actorId,
            scope.storeId,
          );
          await this.subject.storeTaskAccess.assertTaskAccess(
            task,
            actorId,
            canManageTasks,
          );
          await this.subject.storeTaskThread.assertThread(task, scope);
          if (canDiscussCompletedOrder(task)) {
            throw new Error(
              "Forbidden error. The completed order discussion is read-only. Use the support thread.",
            );
          }
          if (
            !(await this.subject.taskChat.canSendTaskChat(
              actorId,
              task,
              canManageTasks,
            ))
          ) {
            throw new Error("Permission error. Task chat access is required");
          }
          const profileId =
            await this.subject.storeEmployees.ensureActorProfile(actorId);
          const saved = await this.subject.customerWork.postTaskMessage(task, {
            customerId: actorId,
            profileId,
            chatId: scope.chatId,
            threadId: scope.threadId,
            text: message.text,
            attachments: message.files,
            hasAttachments: Boolean(message.files?.length),
            sourceSystemId: message.operationKey,
          });
          return { message: saved, status: task.status };
        }),
    );
    if (reply.status !== "closed") {
      this.subject.customerWork.wakePendingWork(scope.taskId);
    }
    const [projected] = await new SocialMessages(this.subject).enrich([
      reply.message,
    ]);
    return projected;
  }
}
