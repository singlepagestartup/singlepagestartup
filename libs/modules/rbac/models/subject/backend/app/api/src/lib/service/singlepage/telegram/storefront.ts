import { v5 as uuidV5 } from "uuid";
import type { TAgentServicesCommand } from "@sps/rbac/models/subject/sdk/model/src/lib/agent-services";
import type { ICustomerWorkView } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../index";
import { Service as CustomerDelivery } from "../ecommerce/customer-work/delivery";
import { criteria } from "../ecommerce/customer-work/utils";

export class Service {
  constructor(
    private readonly subject: Subject,
    private readonly storeSlug: string,
    private readonly telegramChatId: string,
  ) {}

  private get options() {
    return {
      channel: "telegram" as const,
      storeSlug: this.storeSlug,
      telegramChatId: this.telegramChatId,
    };
  }

  async catalog() {
    return this.subject.agentServices.catalog(this.storeSlug);
  }

  async conversations(customerId: string) {
    return this.subject.agentServices.conversations(customerId, this.options);
  }

  async command(customerId: string, command: TAgentServicesCommand) {
    const result = await this.subject.agentServices.execute(
      customerId,
      command,
      this.options,
    );
    if (result.view) {
      await this.queuePrompts(customerId, result.view);
    }
    return result;
  }

  async orderRecommendation(
    customerId: string,
    input: { productId: string; telegramMessageId: string },
  ) {
    const { notification } = this.subject.modules;
    const delivery = await notification.notification.findTelegramReplyDelivery({
      recipient: this.telegramChatId,
      messageId: input.telegramMessageId,
    });
    if (
      delivery?.status !== "sent" ||
      delivery.reciever !== this.telegramChatId ||
      delivery.sourceSystemId !== input.telegramMessageId
    ) {
      throw new Error(
        "Not Found error. The delivered recommendation is unavailable",
      );
    }
    return this.command(customerId, {
      operation: "order-recommendation",
      messageId: delivery.id,
      productId: input.productId,
    });
  }

  async message(
    customerId: string,
    input: {
      text: string;
      messageId: string;
      replyToMessageId?: string;
      replyToCustomerMessageId?: string;
      files: File[];
    },
  ) {
    const sourceSystemId = this.sourceForMessage(input.messageId);
    const [previous] = await this.findConversationMessage(input.messageId);
    if (previous) {
      return { duplicate: true };
    }
    let selected = await this.subject.agentServices.selected(
      customerId,
      this.options,
    );
    if (
      input.replyToMessageId &&
      (!selected ||
        !(await this.isReplyInThread(
          selected.threadId,
          input.replyToMessageId,
        )))
    ) {
      return { staleReply: true };
    }

    if (input.replyToCustomerMessageId) {
      const [original] = await this.findConversationMessage(
        input.replyToCustomerMessageId,
      );
      if (
        !selected ||
        !original ||
        !(await this.isMessageInThread(selected.threadId, original.id))
      ) {
        return { staleReply: true };
      }
    }
    if (!selected && input.text.trim() && !input.files.length) {
      await this.command(customerId, {
        operation: "open-consultation",
        operationKey: uuidV5(
          `telegram-storefront:${this.storeSlug}:${this.telegramChatId}:${input.messageId}`,
          uuidV5.URL,
        ),
      });
      selected = await this.subject.agentServices.selected(
        customerId,
        this.options,
      );
    }
    if (!selected) {
      return {};
    }
    if (input.files.length && !selected.orderId) {
      return { selected, consultationTextOnly: true };
    }
    await this.subject.customerWork.messageFromStorefront({
      customerId,
      taskId: selected.taskId,
      chatId: selected.chatId,
      threadId: selected.threadId,
      text: input.text,
      sourceSystemId,
      telegramStorefrontChatId: this.telegramChatId,
      telegramReplyToMessageId: input.replyToMessageId,
      attachments: input.files,
    });
    return { selected };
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

  private findConversationMessage(messageId: string) {
    return this.subject.modules.social.message.find(
      criteria({
        variant: "customer-work",
        sourceSystemId: this.sourceForMessage(messageId),
      }),
    );
  }

  private async isMessageInThread(threadId: string, messageId: string) {
    const [placement] =
      await this.subject.modules.social.threadsToMessages.find(
        criteria({ threadId, messageId }),
      );
    return Boolean(placement);
  }

  private async isReplyInThread(threadId: string, replyToMessageId: string) {
    const { notification } = this.subject.modules;
    const delivery = await notification.notification.findTelegramReplyDelivery({
      recipient: this.telegramChatId,
      messageId: replyToMessageId,
    });
    if (!delivery) {
      return false;
    }
    return this.isMessageInThread(threadId, delivery.id);
  }
}
