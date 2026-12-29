import type { ICrmWorkspaceThreadQuery } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import type { Service as Subject } from "../../../../../../../../../../../../../../index";
import { criteria } from "../../../../../../../../../../../../../../ecommerce/customer-work/utils";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    scope: ICrmWorkspaceThreadQuery,
    file: { messageId: string; attachmentId: string },
    request: Request,
  ) {
    await this.subject.storeTaskThread.conversationTask(actorId, scope);
    const [chatMessage] =
      await this.subject.modules.social.chatsToMessages.find(
        criteria({ chatId: scope.chatId, messageId: file.messageId }),
      );
    if (!chatMessage) {
      throw new Error("Not Found error. The message attachment is unavailable");
    }
    const result = await this.subject.customerWork.threadAttachment({
      threadId: scope.threadId,
      ...file,
      request,
    });
    await this.subject.storeTaskThread.conversationTask(actorId, scope);
    return result;
  }
}
