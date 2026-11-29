/// <reference types="jest" />

import { Hono } from "hono";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { route } from "@sps/rbac/models/subject/sdk/model";
import { Handler } from "./storefront";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  TELEGRAM_SERVICE_STORE_SLUG: "example-shop",
}));

const operationKey = "9f5bd751-6022-4595-9a9c-17c176a6bdbe";
const messageId = "ca0617ff-b241-4203-b786-e84d6f378bd8";
const host = "http://api.test";

function fixture() {
  const telegramStorefrontCustomer = jest
    .fn()
    .mockResolvedValue({ id: "buyer" });
  const dialog = jest.fn().mockResolvedValue({
    conversation: { taskId: "task" },
  });
  const app = new Hono();
  const handler = new Handler({
    telegramStorefrontCustomer,
    agentServices: { dialog },
    modules: {
      notification: {
        notification: {
          findTelegramReplyDelivery: jest.fn().mockResolvedValue({
            id: messageId,
            status: "sent",
            reciever: "9",
            sourceSystemId: "91",
          }),
        },
      },
    },
  } as never);
  app.post(route + "/telegram/storefront", (ctx) => handler.execute(ctx));
  return { telegramStorefrontCustomer, dialog, app };
}

it.each([1, 2])(
  "forwards %i SDK-encoded attachments to a shared chat turn",
  async (count) => {
    const { app, dialog } = fixture();
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) =>
        app.request(input as string, init),
      );
    try {
      const files = Array.from(
        { length: count },
        (_, index) => new File([`file-${index}`], `attachment-${index}.txt`),
      );
      const result = await api.telegramStorefront({
        host,
        secret: "operator",
        fromId: 9,
        chatId: 9,
        turn: {
          kind: "text",
          text: "",
          telegramMessageId: "5",
          language: "en",
          operationKey,
          files,
        },
      });
      expect(result.conversation?.taskId).toBe("task");
      const [buyer, turn, options] = dialog.mock.calls[0];
      expect(buyer).toBe("buyer");
      expect(turn).toEqual({
        kind: "text",
        text: "",
        language: "en",
        operationKey,
      });
      expect(options).toMatchObject({
        scope: "telegram",
        storeSlug: "example-shop",
        sourceSystemId: "telegram-storefront:9:5",
      });
      const received = options.files as File[];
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

it("resolves a Telegram callback and refuses a client-supplied Social message ID", async () => {
  const { app, dialog, telegramStorefrontCustomer } = fixture();
  const body = new FormData();
  body.set(
    "data",
    JSON.stringify({
      kind: "button",
      language: "en",
      operationKey,
      fromId: "9",
      chatId: "9",
      messageId,
      value: "sf:catalog",
    }),
  );
  const response = await app.request(route + "/telegram/storefront", {
    method: "POST",
    body,
  });
  expect(response.status).toBe(400);
  expect(telegramStorefrontCustomer).not.toHaveBeenCalled();

  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) =>
      app.request(input as string, init),
    );
  try {
    await api.telegramStorefront({
      host,
      secret: "operator",
      fromId: 9,
      chatId: 9,
      turn: {
        kind: "button",
        language: "en",
        operationKey,
        value: "sf:catalog",
        telegramMessageId: "91",
      },
    });
    expect(dialog).toHaveBeenCalledWith(
      "buyer",
      {
        kind: "button",
        language: "en",
        operationKey,
        value: "sf:catalog",
        messageId,
      },
      expect.objectContaining({ scope: "telegram" }),
    );
  } finally {
    fetch.mockRestore();
  }
});
