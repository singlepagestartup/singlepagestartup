/// <reference types="jest" />

import { Bot } from "grammy";
import type { BotFullInfo, Update } from "@grammyjs/types";
import {
  installTelegramStorefront,
  type TelegramStorefrontContext,
} from "./telegram-storefront";

const mockRequest = jest.fn();

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "operator-key",
}));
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
  is_bot: true,
  can_join_groups: true,
  can_manage_bots: false,
  supports_join_request_queries: false,
  can_read_all_group_messages: false,
  supports_guest_queries: false,
  supports_inline_queries: false,
  needs_inline_query_location: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
  has_topic_sidebar: false,
} satisfies BotFullInfo;

function message(update_id: number, text: string): Update {
  return {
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
  };
}

function callback(
  update_id: number,
  data: string,
): Update & { callback_query: NonNullable<Update["callback_query"]> } {
  return {
    update_id,
    callback_query: {
      id: "callback-" + update_id,
      from: user,
      chat_instance: "private",
      data,
      message: { message_id: 88, date: 1, chat, from: botInfo },
    },
  };
}

function fixture() {
  mockRequest
    .mockReset()
    .mockResolvedValue({ conversation: { threadId: "consultation" } });
  const bot = new Bot<TelegramStorefrontContext>("42:test", {
    botInfo,
    client: {
      fetch: async () => {
        throw new Error("Unexpected Telegram network call");
      },
    },
  });
  const answer = jest.fn();
  const reply = jest.fn();
  bot.api.config.use(async (_previous, method, payload) => {
    if (method === "answerCallbackQuery") {
      answer(payload);
    } else if (method === "sendMessage") {
      reply(payload);
      return {
        ok: true,
        result: { message_id: 100, date: 1, chat, ...payload },
      } as never;
    }
    return { ok: true, result: true } as never;
  });
  const logError = jest.fn();
  const files = [new File(["question"], "brief.txt")];
  const messageData = jest.fn(async (ctx) => ({
    description: ctx.message?.text ?? "",
    files: ctx.message?.message_id === 3 ? files : undefined,
  }));
  installTelegramStorefront(bot, { messageData, logError });
  return { bot, reply, answer, logError, messageData, files };
}

it("passes start, multiline input, attachments, and exit to one shared chat without echoing navigation", async () => {
  const { bot, reply, messageData, files } = fixture();
  await bot.handleUpdate(message(1, "/start"));
  await bot.handleUpdate(
    message(2, "Нужна стратегия.\nБюджет уже согласован."),
  );
  await bot.handleUpdate(message(3, ""));
  await bot.handleUpdate(message(4, "/exit@store_bot"));

  expect(mockRequest.mock.calls.map(([{ turn }]) => turn)).toEqual([
    { kind: "start", language: "ru", operationKey: expect.any(String) },
    expect.objectContaining({
      kind: "text",
      text: "Нужна стратегия.\nБюджет уже согласован.",
      telegramMessageId: "2",
      language: "ru",
    }),
    expect.objectContaining({ kind: "text", text: "", files }),
    expect.objectContaining({ kind: "text", text: "/exit" }),
  ]);
  expect(messageData).toHaveBeenCalledTimes(3);
  expect(reply).not.toHaveBeenCalled();
});

it("ignores native topic events and only forwards replies to actual messages", async () => {
  const { bot, reply, messageData } = fixture();
  const topic = {
    message_id: 51,
    date: 1,
    chat,
    from: user,
    message_thread_id: 51,
    is_topic_message: true,
    forum_topic_created: { name: "/start", icon_color: 0 },
    reply_to_message: undefined,
  };
  await bot.handleUpdate({ update_id: 51, message: topic });
  const start = message(52, "/start").message!;
  const catalog = message(53, "/catalog").message!;
  const inTopic = { message_thread_id: 51, is_topic_message: true };
  await bot.handleUpdate({
    update_id: 52,
    message: { ...start, ...inTopic, reply_to_message: topic },
  });
  await bot.handleUpdate({
    update_id: 53,
    message: { ...catalog, ...inTopic, reply_to_message: topic },
  });
  await bot.handleUpdate({
    update_id: 54,
    message: {
      message_id: 54,
      date: 1,
      chat,
      from: user,
      ...inTopic,
      forum_topic_closed: {},
    },
  });
  for (const [id, sender] of [
    [55, user],
    [56, botInfo],
  ] as const) {
    await bot.handleUpdate({
      update_id: id,
      message: {
        ...message(id, "Уточнение").message!,
        ...inTopic,
        reply_to_message: {
          ...catalog,
          from: sender,
          reply_to_message: undefined,
        },
      },
    });
  }
  const turns = mockRequest.mock.calls.map(([{ turn }]) => turn);
  expect(turns).toHaveLength(4);
  expect(turns[1]).toMatchObject({
    text: "/catalog",
    replyToMessageId: undefined,
    replyToCustomerMessageId: undefined,
  });
  expect(turns[2].replyToCustomerMessageId).toBe("53");
  expect(turns[3].replyToMessageId).toBe("53");
  expect(messageData).toHaveBeenCalledTimes(3);
  expect(reply).not.toHaveBeenCalled();
});

it("routes both persisted callback namespaces and preserves the operation key on a retried update", async () => {
  const { bot, answer, reply } = fixture();
  const navigation = callback(10, "sf:catalog");
  await bot.handleUpdate(navigation);
  await bot.handleUpdate(navigation);
  await bot.handleUpdate(
    callback(11, "svc:order:7f209afe-fac2-4463-900b-4ae31473298c"),
  );
  await bot.handleUpdate(
    callback(12, "svc:order:7f209afe-fac2-4463-900b-4ae31473298d"),
  );
  const turns = mockRequest.mock.calls.map(([{ turn }]) => turn);
  expect(turns).toHaveLength(4);
  const [first, duplicate, order, otherOrder] = turns;

  expect(first).toMatchObject({
    kind: "button",
    language: "ru",
    value: "sf:catalog",
    telegramMessageId: "88",
    operationKey: expect.any(String),
  });
  expect(duplicate).toEqual(first);
  expect(order).toMatchObject({
    kind: "button",
    language: "ru",
    value: "svc:order:7f209afe-fac2-4463-900b-4ae31473298c",
    telegramMessageId: "88",
    operationKey: expect.any(String),
  });
  expect(otherOrder).toMatchObject({
    kind: "button",
    language: "ru",
    value: "svc:order:7f209afe-fac2-4463-900b-4ae31473298d",
    telegramMessageId: "88",
    operationKey: expect.any(String),
  });
  expect(new Set([first.operationKey, order.operationKey, otherOrder.operationKey]).size).toBe(3);
  expect(answer.mock.calls.map(([payload]) => payload)).toEqual([
    { callback_query_id: "callback-10" },
    { callback_query_id: "callback-10" },
    { callback_query_id: "callback-11" },
    { callback_query_id: "callback-12" },
  ]);
  expect(reply).not.toHaveBeenCalled();
});

it("rejects foreign callback messages and retains a successful turn if Telegram cannot acknowledge it", async () => {
  const { bot, answer, reply, logError } = fixture();
  const foreign = callback(20, "sf:catalog");
  foreign.callback_query.message = {
    message_id: 88,
    date: 1,
    chat,
    from: user,
  };
  await bot.handleUpdate(foreign);
  expect(mockRequest).not.toHaveBeenCalled();
  expect(answer).toHaveBeenCalledWith(
    expect.objectContaining({
      show_alert: true,
      text: expect.stringContaining("/start"),
    }),
  );
  const error = new Error("Telegram callback query expired");
  answer.mockImplementationOnce(() => {
    throw error;
  });
  await bot.handleUpdate(callback(21, "sf:catalog"));
  await bot.handleUpdate(message(22, "Как оформить заказ?"));

  expect(mockRequest).toHaveBeenCalledTimes(2);
  expect(logError).toHaveBeenCalledWith(error);
  expect(reply).not.toHaveBeenCalled();
});

it("leaves unrelated payment callbacks and updates to the downstream handlers", async () => {
  const { bot, answer, reply } = fixture();
  const answerPreCheckout = jest.fn();
  bot.api.config.use(async (previous, method, payload, signal) => {
    if (method === "answerPreCheckoutQuery") {
      answerPreCheckout(payload);
    }
    return previous(method, payload, signal);
  });
  bot.callbackQuery("rate:approve", (ctx) =>
    ctx.answerCallbackQuery({ text: "Тариф подтверждён" }),
  );
  bot.on("pre_checkout_query", (ctx) => ctx.answerPreCheckoutQuery(true));
  bot.on("message:successful_payment", (ctx) => ctx.reply("Оплата получена"));

  const payment = {
    currency: "RUB",
    total_amount: 10000,
    invoice_payload: "order-1",
  };
  await bot.handleUpdate(message(30, "/start"));
  await bot.handleUpdate(callback(31, "rate:approve"));
  await bot.handleUpdate({
    update_id: 32,
    pre_checkout_query: { id: "checkout-32", from: user, ...payment },
  });
  await bot.handleUpdate({
    update_id: 33,
    message: {
      message_id: 33,
      date: 1,
      chat,
      from: user,
      successful_payment: {
        ...payment,
        telegram_payment_charge_id: "telegram-charge",
        provider_payment_charge_id: "provider-charge",
      },
    },
  });
  await bot.handleUpdate(message(34, "Вопрос"));

  expect(answer.mock.calls.map(([payload]) => payload)).toEqual([
    { callback_query_id: "callback-31", text: "Тариф подтверждён" },
  ]);
  expect(answerPreCheckout.mock.calls.map(([payload]) => payload)).toEqual([
    { pre_checkout_query_id: "checkout-32", ok: true },
  ]);
  expect(reply.mock.calls.map(([payload]) => payload)).toEqual([
    expect.objectContaining({ chat_id: user.id, text: "Оплата получена" }),
  ]);
  expect(mockRequest.mock.calls.map(([{ turn }]) => turn)).toEqual([
    expect.objectContaining({ kind: "start" }),
    expect.objectContaining({ kind: "text", text: "Вопрос" }),
  ]);
});

it("keeps a selected discussion across updates and resumes on the new thread after a switch", async () => {
  const { bot, reply } = fixture();
  mockRequest
    .mockResolvedValueOnce({ conversation: { threadId: "consultation" } })
    .mockResolvedValueOnce({ conversation: { threadId: "order" } })
    .mockResolvedValueOnce({ conversation: { threadId: "order" } });
  await bot.handleUpdate(message(40, "/start"));
  await bot.handleUpdate(
    callback(41, "sf:order:7f209afe-fac2-4463-900b-4ae31473298c"),
  );
  await bot.handleUpdate(message(42, "Кому отправить материалы?"));
  await bot.handleUpdate(message(43, "/exit"));
  await bot.handleUpdate(message(44, "Мои заказы"));
  expect(mockRequest.mock.calls.map(([request]) => request.turn.kind)).toEqual([
    "start",
    "button",
    "text",
    "text",
    "text",
  ]);
  expect(reply).not.toHaveBeenCalled();
});
