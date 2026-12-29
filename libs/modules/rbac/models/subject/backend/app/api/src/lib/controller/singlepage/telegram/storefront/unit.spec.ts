/// <reference types="jest" />

import { Hono } from "hono";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { route } from "@sps/rbac/models/subject/sdk/model";
import { Handler } from "./index";
import { Handler as StorefrontDialog } from "../../ecommerce-module/storefront/dialog";
import { Service as SendDialog } from "../../../../service/startup/ecommerce/customer-work/storefront/dialog";
const buyerId = "6caac476-0f47-4f34-919f-5c137fa17cee";
import { Service as Storefront } from "../../../../service/singlepage/ecommerce/customer-work/storefront";

const operationKey = "9f5bd751-6022-4595-9a9c-17c176a6bdbe";
const messageId = "ca0617ff-b241-4203-b786-e84d6f378bd8";
const host = "http://api.test";

function fixture() {
  const telegramStorefrontCustomer = jest
    .fn()
    .mockResolvedValue({ id: "buyer", senderAccessToken: "buyer-access" });
  const dialog = jest.fn().mockResolvedValue({
    conversation: { taskId: "task" },
  });
  const app = new Hono();
  const storefront = new Storefront({} as never);
  jest.spyOn(storefront, "dialog").mockImplementation(dialog);
  const subject = {
    telegramStorefrontCustomer,
    storefront,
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
  };
  const handler = new Handler(subject as never);
  const web = new StorefrontDialog(new SendDialog(subject as never));
  app.post(route + "/telegram/storefront", (ctx) => handler.execute(ctx));
  app.post("/:id/ecommerce-module/stores/:store/conversations/dialog", (ctx) =>
    web.execute(ctx),
  );
  return { telegramStorefrontCustomer, dialog, app };
}

it("passes each channel's customer JWT to the same consultation dialog", async () => {
  const { app, dialog } = fixture();
  const turn = {
    kind: "text",
    operationKey,
    language: "en",
    text: "Which orders are mine?",
  };
  const web = await app.request(
    `/${buyerId}/ecommerce-module/stores/primary/conversations/dialog`,
    {
      method: "POST",
      headers: {
        authorization: "Bearer web-buyer-access",
        "content-type": "application/json",
      },
      body: JSON.stringify({ turn }),
    },
  );
  expect(web.status).toBe(200);
  await expect(web.json()).resolves.toEqual({
    data: { conversation: { taskId: "task" } },
  });
  expect(dialog).toHaveBeenCalledWith(
    buyerId,
    turn,
    expect.objectContaining({
      scope: "web",
      senderAccessToken: "web-buyer-access",
    }),
  );
  const body = new FormData();
  body.set(
    "data",
    JSON.stringify({
      ...turn,
      fromId: "9",
      chatId: "9",
      telegramMessageId: "2",
    }),
  );
  const telegram = await app.request(route + "/telegram/storefront", {
    method: "POST",
    body,
  });
  expect(telegram.status).toBe(200);
  await expect(telegram.json()).resolves.toEqual({
    data: { conversation: { taskId: "task" } },
  });
  expect(dialog).toHaveBeenCalledWith(
    "buyer",
    turn,
    expect.objectContaining({
      scope: "telegram",
      senderAccessToken: "buyer-access",
    }),
  );
  body.set(
    "data",
    JSON.stringify({
      ...turn,
      fromId: "9",
      chatId: "10",
      telegramMessageId: "2",
    }),
  );
  const wrongChat = await app.request(route + "/telegram/storefront", {
    method: "POST",
    body,
  });
  expect(wrongChat.status).toBe(403);
  expect(dialog).toHaveBeenCalledTimes(2);
});

it.each([1, 2])(
  "forwards %i SDK-encoded attachments to a shared chat turn",
  async (count) => {
    const { app, dialog, telegramStorefrontCustomer } = fixture();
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
      expect(telegramStorefrontCustomer).toHaveBeenCalledWith("9", true);
      expect(JSON.stringify(result)).not.toContain("buyer-access");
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
        senderAccessToken: "buyer-access",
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
      telegramMessageId: "91",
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
    const result = await api.telegramStorefront({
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
    expect(result.conversation?.taskId).toBe("task");
    expect(telegramStorefrontCustomer).toHaveBeenCalledWith("9", false);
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
