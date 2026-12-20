import {
  conversations,
  createConversation,
  type ConversationFlavor,
} from "@grammyjs/conversations";
import type { Bot, Context } from "grammy";
import { v5 as uuidV5 } from "uuid";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import {
  storefrontDialogCallbackPrefix,
  storefrontChatCommands,
  storefrontOrderCallbackPrefix,
} from "@sps/rbac/models/subject/sdk/model/src/lib/storefront";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import type { TTelegramStorefrontTurn } from "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/telegram/storefront";

export type TelegramStorefrontContext = ConversationFlavor<Context>;

interface IHandlers {
  messageData(ctx: Context): Promise<{
    description: string;
    files?: File[];
  }>;
  logError(error: unknown): void;
}

const conversationId = "storefront-dialog";
// RBAC keeps the selected thread between sessions. Limit the update history
// that grammY has to replay for a long-running order.
const maxTurnsPerReplay = 16;
const waitMilliseconds = 10 * 60 * 1000;

export const telegramStorefrontCommands = [
  { command: "start", description: "Открыть чат магазина" },
  ...storefrontChatCommands.map(({ command, ru }) => ({
    command,
    description: ru,
  })),
];

const english = {
  unsupported: "Send a message, photo, or file.",
  unavailable: "Could not send this message. Try again.",
  staleReply:
    "Open the corresponding conversation before replying to this message.",
  invalidButton: "This button is unavailable. Open the store chat with /start.",
};

const russian: typeof english = {
  unsupported: "Отправьте сообщение, фото или файл.",
  unavailable: "Не удалось отправить сообщение. Попробуйте ещё раз.",
  staleReply:
    "Откройте диалог, к которому относится это сообщение, и ответьте в нём.",
  invalidButton:
    "Эта кнопка недоступна. Откройте чат магазина командой /start.",
};

type TTransportResult = { threadId: string } | keyof typeof english;

export function isTelegramStorefrontCallback(value: string) {
  return (
    value.startsWith(storefrontDialogCallbackPrefix) ||
    value.startsWith(storefrontOrderCallbackPrefix)
  );
}

function isStorefrontUpdate(ctx: Context) {
  return (
    ctx.chat?.type === "private" &&
    ctx.from?.id === ctx.chat.id &&
    !ctx.from.is_bot &&
    ((Boolean(ctx.message) && !ctx.message?.successful_payment) ||
      isTelegramStorefrontCallback(ctx.callbackQuery?.data ?? ""))
  );
}

function operationKey(ctx: Context, kind: TTelegramStorefrontTurn["kind"]) {
  const eventId =
    kind === "button" ? ctx.update.update_id : ctx.message?.message_id;
  return uuidV5(
    `telegram-storefront:${ctx.me.id}:${ctx.chat?.id}:${ctx.from?.id}:${kind}:${eventId}`,
    uuidV5.URL,
  );
}

function language(ctx: Context) {
  return ctx.from?.language_code?.startsWith("ru") ? "ru" : "en";
}

export function installTelegramStorefront(
  bot: Bot<TelegramStorefrontContext>,
  handlers: IHandlers,
) {
  const pending = new Map<number, Promise<void>>();
  const privateChat = bot.chatType("private").filter(isStorefrontUpdate);

  privateChat.on(
    [
      "message:forum_topic_created",
      "message:forum_topic_edited",
      "message:forum_topic_closed",
      "message:forum_topic_reopened",
      "message:general_forum_topic_hidden",
      "message:general_forum_topic_unhidden",
    ],
    () => {
      // Telegram topic events do not change the buyer's active SPS discussion.
    },
  );

  privateChat.use(async (ctx, next) => {
    const chatId = ctx.chat.id;
    const previous = pending.get(chatId);
    let release = () => {};
    const update = new Promise<void>((resolve) => {
      release = resolve;
    });
    pending.set(chatId, update);
    await previous;
    try {
      await next();
    } finally {
      release();
      if (pending.get(chatId) === update) {
        pending.delete(chatId);
      }
    }
  });
  privateChat.use(conversations<TelegramStorefrontContext, Context>());

  async function sendTurn(ctx: Context): Promise<TTransportResult> {
    if (
      !RBAC_SECRET_KEY ||
      !ctx.from ||
      !ctx.chat ||
      !isStorefrontUpdate(ctx)
    ) {
      return "unavailable";
    }
    const secret = RBAC_SECRET_KEY;
    const auth = { fromId: ctx.from.id, chatId: ctx.chat.id, secret };
    const locale = language(ctx);
    const callback = ctx.callbackQuery;
    let isReply = false;
    try {
      if (callback?.data) {
        const { message } = callback;
        if (
          !message?.date ||
          !("from" in message) ||
          message.from?.id !== ctx.me.id
        ) {
          return "invalidButton";
        }
        const result = await rbacModuleSubjectApi.telegramStorefront({
          ...auth,
          turn: {
            kind: "button",
            value: callback.data,
            telegramMessageId: String(message.message_id),
            language: locale,
            operationKey: operationKey(ctx, "button"),
          },
        });
        return result.conversation ?? "unavailable";
      }
      if (ctx.hasCommand("start")) {
        const result = await rbacModuleSubjectApi.telegramStorefront({
          ...auth,
          turn: {
            kind: "start",
            language: locale,
            operationKey: operationKey(ctx, "start"),
          },
        });
        return result.conversation ?? "unavailable";
      }
      if (!ctx.message) {
        return "unsupported";
      }
      const { description, files } = await handlers.messageData(ctx);
      if (!description.trim() && !files?.length) {
        return "unsupported";
      }
      const command = storefrontChatCommands.find(
        ({ command }) => ctx.hasCommand(command) && !ctx.match,
      );
      const original = ctx.message.reply_to_message;
      // Telegram supplies the topic root as an implicit reply for ordinary posts.
      const topicRoot =
        ctx.message.is_topic_message &&
        original?.message_id === ctx.message.message_thread_id;
      const originalId =
        original && !topicRoot && !original.forum_topic_created
          ? String(original.message_id)
          : undefined;
      const fromSelf = original?.from?.id === ctx.from.id;
      isReply = Boolean(originalId);
      const result = await rbacModuleSubjectApi.telegramStorefront({
        ...auth,
        turn: {
          kind: "text",
          text: command ? `/${command.command}` : description,
          language: locale,
          operationKey: operationKey(ctx, "text"),
          telegramMessageId: String(ctx.message.message_id),
          replyToMessageId: fromSelf ? undefined : originalId,
          replyToCustomerMessageId: fromSelf ? originalId : undefined,
          files,
        },
      });
      return result.conversation ?? "unavailable";
    } catch (error) {
      handlers.logError(error);
      if (callback) {
        return "invalidButton";
      }
      if (
        isReply &&
        error instanceof Error &&
        error.message.includes("Reply from the matching Telegram conversation")
      ) {
        return "staleReply";
      }
      return "unavailable";
    }
  }

  async function dispatch(ctx: Context) {
    const result = await sendTurn(ctx);
    const labels = language(ctx) === "ru" ? russian : english;
    const error = typeof result === "string" ? labels[result] : undefined;
    if (ctx.callbackQuery) {
      try {
        await ctx.answerCallbackQuery(
          error ? { text: error, show_alert: true } : undefined,
        );
      } catch (error) {
        handlers.logError(error);
      }
    } else if (error) {
      await ctx.reply(error);
    }
    return typeof result === "string" ? null : result.threadId;
  }

  privateChat.use(
    createConversation<TelegramStorefrontContext, Context>(
      async (conversation) => {
        const threadId = await conversation.external(dispatch);
        for (let turn = 1; threadId && turn < maxTurnsPerReplay; turn++) {
          await conversation.waitUntil(isStorefrontUpdate);
          const selectedThreadId = await conversation.external(dispatch);
          if (selectedThreadId !== threadId) {
            return;
          }
        }
      },
      { id: conversationId, maxMillisecondsToWait: waitMilliseconds },
    ),
  );
  privateChat.use(async (ctx) => {
    await ctx.conversation.enter(conversationId);
  });
}
