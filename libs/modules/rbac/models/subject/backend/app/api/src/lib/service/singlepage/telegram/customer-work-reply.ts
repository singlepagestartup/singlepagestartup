import { telegramNotificationIncludesReplyId } from "@sps/notification/models/notification/sdk/model";
import type { Service as Subject } from "../../index";
import { telegramCustomerWorkDestination } from "../ecommerce/customer-work/delivery";
import { criteria } from "../ecommerce/customer-work/utils";

export async function resolveTelegramCustomerWorkReply(
  subject: Subject,
  input: {
    chatId: string;
    threadId: string;
    customerId: string;
    telegramMessageId: unknown;
  },
): Promise<string | null> {
  const { chatId, threadId, customerId, telegramMessageId } = input;
  if (
    typeof telegramMessageId !== "string" ||
    !/^[1-9]\d{0,15}$/.test(telegramMessageId)
  ) {
    return null;
  }
  const destination = await telegramCustomerWorkDestination(subject, {
    chatId,
    threadId,
    customerId,
  });
  if (!destination?.nativeTopic) {
    return null;
  }
  const { notification, social } = subject.modules;
  const delivery = await notification.notification.findTelegramReplyDelivery({
    recipient: destination.account,
    messageId: telegramMessageId,
  });
  if (
    delivery?.status !== "sent" ||
    delivery.reciever !== destination.account ||
    !telegramNotificationIncludesReplyId(delivery, telegramMessageId)
  ) {
    return null;
  }
  const [[chatPlacement], [threadPlacement]] = await Promise.all([
    social.chatsToMessages.find(criteria({ chatId, messageId: delivery.id })),
    social.threadsToMessages.find(
      criteria({ threadId, messageId: delivery.id }),
    ),
  ]);
  return chatPlacement && threadPlacement ? delivery.id : null;
}
