/// <reference types="jest" />

import { Bot } from "grammy";
import type { Update } from "@grammyjs/types";
import {
  installTelegramStorefront,
  type TelegramStorefrontContext,
} from "./telegram-storefront";

const mockRequest = jest.fn();
const recommendedProductId = "7f209afe-fac2-4463-900b-4ae31473298c";

jest.mock("@sps/shared-utils", () => ({ RBAC_SECRET_KEY: "operator-key" }));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: { telegramStorefront: (...args: unknown[]) => mockRequest(...args) },
}));

const user = {
  id: 9,
  first_name: "Покупатель",
  is_bot: false,
  language_code: "ru",
};
const chat = {
  id: user.id,
  first_name: user.first_name,
  type: "private" as const,
};
const botInfo = {
  id: 42,
  first_name: "Магазин",
  username: "store_bot",
  is_bot: true as const,
  can_join_groups: true,
  can_manage_bots: false,
  supports_join_request_queries: false,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
};

it("opens the storefront, enters consultation with its menu, forwards a message once and exits", async () => {
  const bot = new Bot<TelegramStorefrontContext>("42:test", { botInfo });
  const replies: Array<{
    text: string;
    reply_markup?: {
      inline_keyboard: Array<
        Array<{
          text: string;
          callback_data: string;
        }>
      >;
    };
  }> = [];
  bot.api.config.use(async (_previous, method, payload) => {
    if (method === "sendMessage") {
      replies.push(payload as (typeof replies)[number]);
      return {
        ok: true,
        result: { message_id: replies.length + 100, date: 1, chat, ...payload },
      } as never;
    }
    return { ok: true, result: true } as never;
  });
  const logError = jest.fn();
  installTelegramStorefront(bot, {
    logError,
    messageData: async (ctx) => ({
      sourceSystemId: String(ctx.message?.message_id),
      description: ctx.message?.text ?? "",
    }),
  });

  const selected = {
    taskId: "consultation",
    status: "active",
    title: "Консультация",
  };
  let active = false;
  mockRequest.mockImplementation(async ({ operation }) => {
    if (operation.action === "catalog") {
      return { consultation: true, categories: [], services: [] };
    }
    if (operation.action === "conversations") {
      return active
        ? { items: [selected], selectedTaskId: selected.taskId }
        : { items: [] };
    }
    if (operation.action === "command") {
      active = operation.command.operation !== "exit";
      return active
        ? {
            view: {
              status: "active",
              taskId: selected.taskId,
              workflow: { title: "Консультация" },
            },
          }
        : {};
    }
    return { selected };
  });

  const message = (update_id: number, text: string): Update => ({
    update_id,
    message: {
      message_id: update_id,
      from: user,
      chat,
      date: 1,
      text,
      ...(text.startsWith("/") && {
        entities: [{ offset: 0, length: text.length, type: "bot_command" }],
      }),
    },
  });

  await bot.handleUpdate(message(1, "/start"));
  const home = replies[0];
  expect(home.text).toContain("Я консультант магазина");
  const buttons = home.reply_markup?.inline_keyboard.flat() ?? [];
  expect(buttons.map(({ text }) => text)).toEqual([
    "Каталог",
    "Мои заказы",
    "Задать вопрос",
  ]);
  const ask = buttons.find(({ text }) => text === "Задать вопрос");
  if (!ask) {
    throw new Error("The storefront consultation button is missing");
  }
  await bot.handleUpdate({
    update_id: 2,
    callback_query: {
      id: "ask",
      from: user,
      chat_instance: "private",
      data: ask.callback_data,
      message: { message_id: 101, date: 1, chat },
    },
  });
  expect(replies[1].text).toContain("Напишите сообщение.");
  await bot.handleUpdate(message(3, "Что вы предлагаете?"));
  await bot.handleUpdate(message(4, "/exit"));
  expect(replies[2].text).toContain("Вы вышли из диалога");
  expect(logError).not.toHaveBeenCalled();
  expect(mockRequest.mock.calls.map(([{ operation }]) => operation)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        action: "message",
        text: "Что вы предлагаете?",
      }),
      { action: "command", command: { operation: "exit" } },
    ]),
  );
  expect(
    mockRequest.mock.calls.filter(
      ([{ operation }]) => operation.action === "message",
    ),
  ).toHaveLength(1);
});

it.each([
  { acknowledgement: "succeeds", error: undefined },
  {
    acknowledgement: "expires",
    error: new Error("Telegram callback query expired"),
  },
])(
  "opens the recommended order when the Telegram acknowledgement $acknowledgement",
  async ({ error }) => {
    mockRequest.mockReset();
    const bot = new Bot<TelegramStorefrontContext>("42:test", { botInfo });
    const reply = jest.fn();
    const answer = jest.fn();
    if (error) {
      answer.mockImplementationOnce(() => {
        throw error;
      });
    }
    bot.api.config.use(async (_previous, method, payload) => {
      if (method === "sendMessage") {
        reply(payload);
        return {
          ok: true,
          result: { message_id: 100, date: 1, chat, ...payload },
        } as never;
      }
      if (method === "answerCallbackQuery") {
        answer(payload);
      }
      return { ok: true, result: true } as never;
    });
    const logError = jest.fn();
    installTelegramStorefront(bot, {
      logError,
      messageData: async (ctx) => ({
        sourceSystemId: String(ctx.message?.message_id),
        description: ctx.message?.text ?? "",
      }),
    });
    const order = {
      taskId: "order-task",
      orderId: "order-reference",
      productTitle: { ru: "Бриф бизнеса" },
      status: "active",
    };
    mockRequest.mockImplementation(async ({ operation }) => {
      if (operation.action === "order-recommendation") {
        return { view: order };
      }
      return { selected: order };
    });
    const recommendation = {
      id: "service-order",
      from: user,
      chat_instance: "private",
      data: `svc:order:${recommendedProductId}`,
      message: { message_id: 88, date: 1, chat, from: botInfo },
    };

    await bot.handleUpdate({ update_id: 10, callback_query: recommendation });
    await bot.handleUpdate({
      update_id: 11,
      callback_query: { ...recommendation, id: "service-order-retry" },
    });
    await bot.handleUpdate({
      update_id: 12,
      message: {
        message_id: 89,
        from: user,
        chat,
        date: 1,
        text: "Материалы для брифа",
      },
    });

    expect(mockRequest.mock.calls.map(([{ operation }]) => operation)).toEqual([
      {
        action: "order-recommendation",
        productId: recommendedProductId,
        telegramMessageId: "88",
      },
      {
        action: "order-recommendation",
        productId: recommendedProductId,
        telegramMessageId: "88",
      },
      {
        action: "message",
        messageId: "89",
        text: "Материалы для брифа",
      },
    ]);
    expect(answer).toHaveBeenCalledTimes(2);
    expect(reply).toHaveBeenCalledTimes(2);
    expect(reply).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        text: expect.stringContaining("Бриф бизнеса"),
      }),
    );
    expect(reply).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        text: expect.stringContaining("Бриф бизнеса"),
      }),
    );
    expect(logError.mock.calls).toEqual(error ? [[error]] : []);
  },
);

it("rejects forged recommendations and reports an unavailable order", async () => {
  const failure = new Error("Recommendation unavailable");
  mockRequest.mockReset().mockRejectedValue(failure);
  const bot = new Bot<TelegramStorefrontContext>("42:test", { botInfo });
  const answer = jest.fn();
  const reply = jest.fn();
  bot.api.config.use(async (_previous, method, payload) => {
    if (method === "answerCallbackQuery") {
      answer(payload);
    } else if (method === "sendMessage") {
      reply(payload);
    }
    return { ok: true, result: true } as never;
  });
  const logError = jest.fn();
  installTelegramStorefront(bot, { logError, messageData: jest.fn() });

  const template = {
    from: user,
    chat_instance: "private",
    data: `svc:order:${recommendedProductId}`,
    message: { message_id: 88, date: 1, chat, from: botInfo },
  };
  await bot.handleUpdate({
    update_id: 20,
    callback_query: {
      ...template,
      id: "malformed",
      data: "svc:order:unknown",
    },
  });
  await bot.handleUpdate({
    update_id: 21,
    callback_query: {
      ...template,
      id: "foreign-message",
      message: { ...template.message, from: { ...botInfo, id: 8800 } },
    },
  });
  await bot.handleUpdate({
    update_id: 22,
    callback_query: { ...template, id: "expired" },
  });

  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(answer).toHaveBeenCalledTimes(3);
  expect(answer).toHaveBeenLastCalledWith(
    expect.objectContaining({
      show_alert: true,
      text: expect.stringContaining("/catalog"),
    }),
  );
  expect(reply).not.toHaveBeenCalled();
  expect(logError).toHaveBeenCalledWith(failure);
});
