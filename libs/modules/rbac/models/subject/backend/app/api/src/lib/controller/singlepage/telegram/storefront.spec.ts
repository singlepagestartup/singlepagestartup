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
