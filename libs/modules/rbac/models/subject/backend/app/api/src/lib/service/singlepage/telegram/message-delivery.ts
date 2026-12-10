import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import type { Service as Subject } from "../../index";
import { criteria, inIds } from "../ecommerce/customer-work/utils";
import {
  getAudioTranscriptionStatus,
  isEligibleAudioFile,
  shouldSkipOrdinaryNotificationForAudioTranscription,
} from "../social-module/chat/audio-transcription";
import type { MessageScope } from "../social-module/chat/message-delivery";

type Placement = Pick<
  MessageScope,
  "message" | "chatId" | "threadId" | "task" | "support"
>;

export class TelegramMessageDelivery {
  constructor(private readonly subject: Subject) {}

  async destination(chatId: string, threadId: string) {
    const { social } = this.subject.modules;
    const chat = await social.chat.findById({ id: chatId });
    const account = chat?.sourceSystemId;
    if (
      chat?.variant !== "telegram" ||
      !account ||
      !/^-?[1-9]\d{0,15}$/.test(account)
    )
      return;
    const [thread, links] = await Promise.all([
      social.thread.findById({ id: threadId }),
      social.chatsToThreads.find(criteria({ threadId })),
    ]);
    if (!thread || links.length !== 1 || links[0].chatId !== chatId) return;
    const topic = thread.sourceSystemId;
    if (
      !topic &&
      thread.variant === "default" &&
      links[0].variant === "default"
    ) {
      return { account, topic: undefined };
    }
    if (
      topic &&
      /^[1-9]\d{0,15}$/.test(topic) &&
      ["telegram", "custom"].includes(thread.variant) &&
      links[0].variant === "telegram"
    ) {
      return { account, topic };
    }
    return;
  }

  private skip(message: Placement["message"]) {
    return (
      message.variant === "customer-work" ||
      Boolean(message.workReplyKey) ||
      /^\d+$/.test(message.sourceSystemId ?? "") ||
      Array.isArray(message.metadata?.telegram?.sourceMessageIds) ||
      shouldSkipOrdinaryNotificationForAudioTranscription(message)
    );
  }

  async deliver(messageId: string, state: Placement) {
    const { message, chatId, threadId } = state;
    if (
      message.id !== messageId ||
      state.task ||
      state.support ||
      this.skip(message)
    )
      return;
    const target = await this.destination(chatId, threadId);
    if (!target) return;
    const { social, fileStorage, notification } = this.subject.modules;
    const links = await social.messagesToFileStorageModuleFiles.find(
      criteria({ messageId }),
    );
    const fileIds = links
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((link) => link.fileStorageModuleFileId);
    const files = fileIds.length
      ? await fileStorage.file.publicMetadata(inIds("id", fileIds))
      : [];
    // The creation transaction may commit before prepareAndRun marks the audio as processing.
    if (
      !getAudioTranscriptionStatus(message) &&
      files.some(isEligibleAudioFile)
    )
      return;
    const publicFiles = fileIds.flatMap((id) => {
      const path = files.find((file) => file.id === id)?.file;
      // Only local public assets may be resolved into URLs for this transport.
      if (
        !path ||
        !/^\/(?!\/)/.test(path) ||
        /[\\%?#]|(?:^|\/)\.{1,2}(?:\/|$)/.test(path)
      )
        return [];
      return [NEXT_PUBLIC_API_SERVICE_URL + "/public" + path];
    });
    if (!message.description?.trim() && !publicFiles.length) return;
    const queued = await notification.topic.queueConversationReply({
      nativePlacement: { chatId, threadId },
      messageId,
      destination: { provider: "telegram", account: target.account },
      description: message.description,
      interaction: message.interaction,
      thread: target.topic ? { sourceSystemId: target.topic } : undefined,
      fileIds: [],
      publicFiles,
    });
    if (!queued)
      throw new Error(
        "Configuration error. Telegram conversation template or topic is unavailable",
      );
  }

  async waitForReceipt(
    message: Placement["message"],
    chatId: string,
    threadId: string,
  ) {
    if (this.skip(message)) return;
    const target = await this.destination(chatId, threadId);
    if (!target) return;
    if (
      await this.subject.modules.social.chatsToCrmModuleTasks.forThread(
        threadId,
        chatId,
      )
    )
      return;
    const deadline = Date.now() + 15_000;
    this.subject.wakeMessage(message.id);
    do {
      const result =
        await this.subject.modules.notification.notification.findById({
          id: message.id,
        });
      if (
        result &&
        (result.reciever !== target.account ||
          result.status === "error" ||
          result.status === "sent")
      )
        return;
      await new Promise((resolve) => setTimeout(resolve, 150));
    } while (Date.now() < deadline);
  }
}
