import type {
  IStorefrontConversation,
  TStorefrontDialogTurn,
} from "@sps/rbac/models/subject/sdk/model/src/lib/storefront";
import type { ICustomerWorkView } from "@sps/rbac/models/subject/sdk/model";
import type { TTelegramStorefrontTurn } from "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/telegram/storefront";
import type { Service as Subject } from "../../../index";
import {
  bindTelegramCustomerWorkThread,
  Service as CustomerDelivery,
  telegramCustomerWorkDestination,
} from "../../../startup/ecommerce/customer-work/delivery";
import type { IStorefrontDialogContext } from "../../ecommerce/customer-work/storefront-dialog";
import { criteria } from "../../ecommerce/customer-work/utils";

export class Service {
  constructor(
    private readonly subject: Subject,
    private readonly telegramChatId: string,
  ) {}

  async turn(
    customerId: string,
    input: TTelegramStorefrontTurn,
    files: File[],
    senderAccessToken?: string,
  ) {
    const { kind, operationKey, language } = input;
    const common = { operationKey, language };
    let turn: TStorefrontDialogTurn = { ...common, kind: "start" };
    let sourceSystemId: string | undefined;
    let replyToMessageId: string | undefined;
    let verifyThread:
      ((conversation: IStorefrontConversation) => Promise<void>) | undefined;
    if (kind === "button") {
      const delivered = await this.delivery(input.telegramMessageId);
      if (delivered?.sourceSystemId !== input.telegramMessageId) {
        throw new Error("Not Found error. This Telegram button is unavailable");
      }
      turn = { ...common, kind, messageId: delivered.id, value: input.value };
      verifyThread = (conversation) =>
        this.verifyDestination(customerId, conversation);
    } else if (kind === "text") {
      turn = { ...common, kind, text: input.text };
      sourceSystemId = this.sourceForMessage(input.telegramMessageId);
      if (input.replyToMessageId) {
        const original = await this.delivery(input.replyToMessageId);
        if (!original) {
          throw new Error(
            "Conflict error. Reply from the matching Telegram conversation",
          );
        }
        replyToMessageId = original.id;
      }
      if (input.replyToMessageId || input.replyToCustomerMessageId) {
        verifyThread = (conversation) =>
          this.verifyReply(customerId, conversation, {
            ownReplyId: input.replyToCustomerMessageId,
            deliveredReplyId: replyToMessageId,
          });
      }
    }

    return this.subject.storefront.dialog(customerId, turn, {
      scope: "telegram",
      telegramChatId: this.telegramChatId,
      senderAccessToken,
      files,
      sourceSystemId,
      replyToMessageId,
      ...this.options(customerId, kind),
      verifyThread,
    });
  }

  options(
    customerId: string,
    kind: TTelegramStorefrontTurn["kind"],
  ): Pick<IStorefrontDialogContext, "onReply" | "verifyThread"> & {
    onSelect: (conversation: IStorefrontConversation) => Promise<void>;
  } {
    return {
      ...(kind === "button" && {
        verifyThread: (conversation: IStorefrontConversation) =>
          this.verifyDestination(customerId, conversation),
      }),
      onReply: async ({ chatId, threadId }, message) => {
        await new CustomerDelivery(this.subject).queue({
          customerId,
          chatId,
          threadId,
          message,
        });
      },
      onSelect: async ({
        chatId,
        threadId,
        orderId,
        storeId,
        taskId,
        status,
        threadVariant,
      }) => {
        await bindTelegramCustomerWorkThread(this.subject, {
          customerId,
          chatId,
          threadId,
          telegramChatId: this.telegramChatId,
        });
        if (
          kind !== "text" &&
          orderId &&
          status !== "closed" &&
          threadVariant !== "support"
        ) {
          const view = await this.subject.customerWork.view(customerId, {
            storeId,
            taskId,
          });
          await this.queuePrompts(customerId, view);
        }
      },
    };
  }

  private async queuePrompts(customerId: string, view: ICustomerWorkView) {
    const { notification, social } = this.subject.modules;
    const pending = new Set(
      [view.ratePromptMessageId, view.workflow?.checkoutPromptId].filter(
        (id): id is string => Boolean(id),
      ),
    );
    for (const id of pending) {
      const [existing, [placement], message] = await Promise.all([
        notification.notification.findById({ id }),
        social.threadsToMessages.find(
          criteria({ threadId: view.threadId, messageId: id }),
        ),
        social.message.findById({ id }),
      ]);
      if (!existing && placement && message) {
        await new CustomerDelivery(this.subject).queue({
          customerId,
          chatId: view.chatId,
          threadId: view.threadId,
          message,
        });
      }
    }
  }

  private sourceForMessage(messageId: string) {
    return `telegram-storefront:${this.telegramChatId}:${messageId}`;
  }

  private async delivery(messageId: string) {
    const { notification } = this.subject.modules;
    const delivery = await notification.notification.findTelegramReplyDelivery({
      recipient: this.telegramChatId,
      messageId,
    });
    if (
      delivery?.status === "sent" &&
      delivery.reciever === this.telegramChatId
    ) {
      return delivery;
    }
    return undefined;
  }

  private async verifyReply(
    customerId: string,
    conversation: IStorefrontConversation,
    input: { ownReplyId?: string; deliveredReplyId?: string },
  ) {
    const { threadId } = conversation;
    const { social } = this.subject.modules;
    const checkPlacement = async (messageId: string | undefined) => {
      if (!messageId) {
        return false;
      }
      const [placement] = await social.threadsToMessages.find(
        criteria({ threadId, messageId }),
      );
      return Boolean(placement);
    };
    let ownReplyMatches = true;
    if (input.ownReplyId) {
      const sourceSystemId = this.sourceForMessage(input.ownReplyId);
      const [original] = await social.message.find(
        criteria({ variant: "customer-work", sourceSystemId }),
      );
      ownReplyMatches = await checkPlacement(original?.id);
      if (!ownReplyMatches && conversation.threadVariant === "support") {
        ownReplyMatches =
          await this.subject.customerWork.orderSupport.matchesCustomerSource({
            customerId,
            ...conversation,
            sourceSystemId,
          });
      }
    }
    let deliveredReplyMatches = true;
    if (input.deliveredReplyId) {
      deliveredReplyMatches = await checkPlacement(input.deliveredReplyId);
    }
    if (!ownReplyMatches || !deliveredReplyMatches) {
      throw new Error(
        "Conflict error. Reply from the matching Telegram conversation",
      );
    }
    await this.verifyDestination(customerId, conversation);
  }

  private async verifyDestination(
    customerId: string,
    conversation: IStorefrontConversation,
  ) {
    const destination = await telegramCustomerWorkDestination(this.subject, {
      customerId,
      ...conversation,
    });
    if (destination?.account !== this.telegramChatId) {
      throw new Error(
        "Not Found error. This Telegram conversation is unavailable",
      );
    }
  }
}
