import type {
  ICrmWorkspaceConversation,
  ICrmWorkspaceThreadQuery,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import {
  orderResultFiles,
  type IOrderWorkView,
} from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import { deliveredOrderWorkFile } from "@sps/ecommerce/models/order/sdk/model";
import type { Service as Subject } from "../../../../../../../../../../index";
import { criteria } from "../../../../../../../../../../ecommerce/customer-work/utils";
import { Service as SocialActions } from "../../../../../../../../../../../startup/social-module/chat/actions";
import { Service as SocialMessages } from "../../../../../../../../../../../startup/social-module/chat/messages";
import { Service as SocialParticipants } from "../../../../../../../../../../../startup/social-module/chat/participants";

export class Service {
  constructor(protected readonly subject: Subject) {}

  private async conversationMessages(
    subjectId: string,
    scope: ICrmWorkspaceThreadQuery,
  ) {
    const { social } = this.subject.modules;
    const links = await social.threadsToMessages.find(
      criteria({ threadId: scope.threadId }),
    );
    if (!links.length) {
      return [];
    }
    const chatMessages = await social.chatsToMessages.find({
      params: {
        filters: {
          and: [
            { column: "chatId", method: "eq", value: scope.chatId },
            {
              column: "messageId",
              method: "inArray",
              value: links.map(({ messageId }) => messageId),
            },
          ],
        },
      },
    });
    if (!chatMessages.length) {
      return [];
    }
    const messages = await social.message.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: chatMessages.map(({ messageId }) => messageId),
            },
          ],
        },
        orderBy: {
          and: [
            { column: "createdAt", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    return new SocialMessages(this.subject).enrich(messages, {
      subjectId,
      chatId: scope.chatId,
      threadId: scope.threadId,
    });
  }

  private async conversationActions(scope: ICrmWorkspaceThreadQuery) {
    const { social } = this.subject.modules;
    const links = await social.threadsToActions.find(
      criteria({ threadId: scope.threadId }),
    );
    if (!links.length) {
      return [];
    }
    const chatActions = await social.chatsToActions.find({
      params: {
        filters: {
          and: [
            { column: "chatId", method: "eq", value: scope.chatId },
            {
              column: "actionId",
              method: "inArray",
              value: links.map(({ actionId }) => actionId),
            },
          ],
        },
      },
    });
    if (!chatActions.length) {
      return [];
    }
    const actions = await social.action.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: chatActions.map(({ actionId }) => actionId),
            },
          ],
        },
      },
    });
    return new SocialActions(this.subject).enrich(actions);
  }

  async execute(
    actorId: string,
    scope: ICrmWorkspaceThreadQuery,
  ): Promise<ICrmWorkspaceConversation> {
    const { task, channel } =
      await this.subject.storeTaskThread.conversationTask(actorId, scope);
    const [messages, actions, participants, work] = await Promise.all([
      this.conversationMessages(actorId, scope),
      this.conversationActions(scope),
      new SocialParticipants(this.subject).execute({
        socialModuleChatId: scope.chatId,
      }),
      this.subject.storeTaskThread.taskOrderWork(task),
    ]);
    let visibleParticipants = participants;
    if (
      actorId !== task.customerId &&
      (await this.subject.taskChatSettings.sharedCustomerThread(
        task,
        scope.chatId,
      ))
    ) {
      const customerAndAssignee =
        await this.subject.taskChatSettings.protectedProfiles(
          task,
          scope.chatId,
        );
      const authors = new Set([
        ...customerAndAssignee,
        ...messages.flatMap(({ authorProfileIds }) => authorProfileIds ?? []),
      ]);
      visibleParticipants = participants.filter(({ id }) => authors.has(id));
    }
    let order: IOrderWorkView | null = null;
    if (work) {
      const artifact = (id: string) => {
        const { storeId, taskId, chatId, threadId } = scope;
        return {
          id,
          path: `/api/rbac/subjects/${actorId}/ecommerce-module/stores/${storeId}/crm-module/tasks/${taskId}/social-module/chats/${chatId}/threads/${threadId}/artifacts/${id}`,
        };
      };
      order = {
        orderId: work.orderId,
        taskId: work.taskId,
        storeId: work.storeId,
        state: work.state,
        ...orderResultFiles(work, artifact),
        receipt: null,
        deliveryStatus:
          (work.paid && work.deliveredAt) || deliveredOrderWorkFile(work)
            ? "available"
            : "pending",
        trackingNumber: null,
      };
    }
    return {
      title: channel.title ?? "",
      canSend: await this.subject.taskChat.canSendTaskChat(
        actorId,
        task,
        (await this.subject.storeAccess.taskAccess(actorId, task.storeId))
          .canManageTasks,
      ),
      messages,
      actions,
      participants: visibleParticipants.map((profile) => ({
        ...profile,
        metadata: {},
        allowedMcpServerIds: [],
      })),
      order,
    };
  }
}
