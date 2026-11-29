/// <reference types="jest" />

import { Bot } from "grammy";
import type { Update } from "@grammyjs/types";
import {
  installTelegramStorefront,
  type TelegramStorefrontContext,
} from "./telegram-storefront";

const mockRequest = jest.fn();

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
