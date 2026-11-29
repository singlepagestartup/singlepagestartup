/// <reference types="jest" />

import { Hono } from "hono";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { route } from "@sps/rbac/models/subject/sdk/model";
import { Handler } from "./storefront";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  TELEGRAM_SERVICE_STORE_SLUG: "example-shop",
}));

it.each([1, 2])(
  "forwards %i SDK-encoded Telegram file attachments through Hono",
  async (attachmentCount) => {
    const messageFromStorefront = jest.fn();
    const app = new Hono();
    const handler = new Handler({
      telegramStorefrontCustomer: async () => ({ id: "buyer" }),
      agentServices: {
        selected: async () => ({
          storeId: "store",
          orderId: "order",
          taskId: "task",
          chatId: "shared-chat",
          threadId: "shared-thread",
          title: "Order",
          status: "active",
        }),
      },
      modules: { social: { message: { find: async () => [] } } },
      customerWork: { messageFromStorefront },
    } as never);
    app.post(route + "/telegram/storefront", (ctx) => handler.execute(ctx));

    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) =>
        app.request(input as string, init),
      );
    try {
      const files = Array.from(
        { length: attachmentCount },
        (_, index) =>
          new File([`file-${index}`], `attachment-${index}.txt`, {
            type: "text/plain",
          }),
      );
      const result = await api.telegramStorefront({
        host: "http://api.test",
        secret: "operator",
        fromId: 9,
        chatId: 9,
        operation: { action: "message", messageId: "5", text: "", files },
      });

      expect(result.selected?.taskId).toBe("task");
      expect(messageFromStorefront).toHaveBeenCalledTimes(1);
      const received: File[] =
        messageFromStorefront.mock.calls[0][0].attachments;
      expect(received.map(({ name }) => name)).toEqual(
        files.map(({ name }) => name),
      );
      await expect(
        Promise.all(received.map((file) => file.text())),
      ).resolves.toEqual(files.map((_, index) => `file-${index}`));
    } finally {
      fetch.mockRestore();
    }
  },
);

it("opens a recommendation only through its Telegram delivery ID", async () => {
  const productId = "7f209afe-fac2-4463-900b-4ae31473298c";
  const messageId = "ca0617ff-b241-4203-b786-e84d6f378bd8";
  const telegramStorefrontCustomer = jest
    .fn()
    .mockResolvedValue({ id: "buyer" });
  const execute = jest
    .fn()
    .mockResolvedValue({ view: { taskId: "new-order" } });
  const findTelegramReplyDelivery = jest.fn().mockResolvedValue({
    id: messageId,
    reciever: "23",
    sourceSystemId: "91",
    status: "sent",
  });
  const app = new Hono();
  const handler = new Handler({
    telegramStorefrontCustomer,
    agentServices: { execute },
    modules: { notification: { notification: { findTelegramReplyDelivery } } },
  } as never);
  app.post(route + "/telegram/storefront", (ctx) => handler.execute(ctx));

  const body = new FormData();
  body.set(
    "data",
    JSON.stringify({
      action: "command",
      fromId: "23",
      chatId: "23",
      command: {
        operation: "order-recommendation",
        messageId,
        productId,
      },
    }),
  );
  const response = await app.request(route + "/telegram/storefront", {
    method: "POST",
    body,
  });

  expect(response.status).toBe(400);
  expect(telegramStorefrontCustomer).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();

  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) =>
      app.request(input as string, init),
    );
  try {
    await expect(
      api.telegramStorefront({
        host: "http://api.test",
        secret: "operator",
        fromId: 23,
        chatId: 23,
        operation: {
          action: "order-recommendation",
          productId,
          telegramMessageId: "91",
        },
      }),
    ).resolves.toEqual({ view: { taskId: "new-order" } });
    expect(findTelegramReplyDelivery).toHaveBeenCalledWith({
      recipient: "23",
      messageId: "91",
    });
    expect(execute).toHaveBeenCalledWith(
      "buyer",
      { operation: "order-recommendation", productId, messageId },
      { channel: "telegram", telegramChatId: "23", storeSlug: "example-shop" },
    );
  } finally {
    fetch.mockRestore();
  }
});
