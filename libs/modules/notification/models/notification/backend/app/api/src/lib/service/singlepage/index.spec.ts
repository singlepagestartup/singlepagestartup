/**
 * BDD Suite: Notification send idempotency
 *
 * Given a notification send request may reference missing, expired, or valid notifications
 * When the notification send service processes the request
 * Then it skips non-repeatable delivery outcomes and preserves valid provider delivery
 */
import { Service } from ".";
import { IModel } from "@sps/notification/models/notification/sdk/model";
import { api as notificationsToTemplatesApi } from "@sps/notification/relations/notifications-to-templates/sdk/server";
import { api as templateApi } from "@sps/notification/models/template/sdk/server";

const mockTelegramSendDocument = jest.fn();
const mockTelegramSendMessage = jest.fn();
const mockTelegramEditMessageCaption = jest.fn();
const mockTelegramEditMessageText = jest.fn();
const mockSesSendEmail = jest.fn();

const mockDownload = jest.fn();
jest.mock(
  "../../../../../../../../../../../shared/backend/utils/src/lib/outbound-url/transport",
  () => ({
    requestOutboundUrl: async (target, init, signal) => ({
      response: await mockDownload(
        target.url.href,
        init.method ?? "GET",
        signal,
      ),
      close: async () => undefined,
    }),
  }),
);
jest.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.215.14", family: 4 }],
}));

jest.mock("@sps/shared-third-parties", () => ({
  ...jest.requireActual("@sps/shared-third-parties"),
  AWS: function () {
    return { ses: { sendEmail: mockSesSendEmail } };
  },
  TelegramBot: function (...args: unknown[]) {
    return new (jest.requireMock("grammy").Bot)(...args);
  },
}));

jest.mock("grammy", () => ({
  Bot: jest.fn().mockImplementation(() => ({
    api: {
      editMessageCaption: mockTelegramEditMessageCaption,
      editMessageText: mockTelegramEditMessageText,
      sendDocument: mockTelegramSendDocument,
      sendMessage: mockTelegramSendMessage,
    },
  })),
  InputFile: jest.fn(),
}));

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  AWS_SES_FROM_EMAIL: "auth@example.com",
  NEXT_PUBLIC_API_SERVICE_URL: "http://127.0.0.1:4000",
  OUTBOUND_URL_ALLOWED_ORIGINS: "",
  RBAC_SECRET_KEY: "test-rbac-secret",
  TELEGRAM_SERVICE_BOT_TOKEN: "test-telegram-token",
}));

jest.mock(
  "@sps/notification/relations/notifications-to-templates/sdk/server",
  () => ({
    api: {
      find: jest.fn(),
    },
  }),
);

jest.mock("@sps/notification/models/template/sdk/server", () => ({
  api: {
    find: jest.fn(),
    render: jest.fn(),
  },
}));

const notificationsToTemplatesFindMock =
  notificationsToTemplatesApi.find as jest.Mock;
const templateFindMock = templateApi.find as jest.Mock;

function createNotification(overrides: Partial<IModel> = {}): IModel {
  const now = new Date();

  return {
    id: "notification-id",
    createdAt: now,
    updatedAt: now,
    variant: "default",
    status: "new",
    title: "Notification title",
    data: {},
    reciever: "receiver@example.com",
    attachments: [],
    sendAfter: new Date(now.getTime() - 1000),
    sourceSystemId: null,
    ...overrides,
  } as IModel;
}

function createService(overrides: Record<string, jest.Mock> = {}) {
  return Object.assign(Object.create(Service.prototype), {
    findById: jest.fn(),
    delete: jest.fn(),
    update: jest.fn(),
    provider: jest.fn(),
    ...overrides,
  }) as Service & Record<string, jest.Mock>;
}

describe("Given a verification code for an email address", () => {
  const renderVerificationCode = jest.fn();
  const service = createService();
  Object.defineProperty(service, "module", {
    value: { template: { renderVerificationCode } },
  });
  const mail = { email: "reader@example.com", code: "012345" };
  const rendered = { subject: "Подтвердите адрес", html: "<p>Код 012345</p>" };

  beforeEach(() => {
    mockSesSendEmail.mockReset().mockResolvedValue({ MessageId: "accepted" });
    renderVerificationCode.mockReset().mockResolvedValue(rendered);
  });

  it("sends the localized Host result once without putting the recipient in the render payload", async () => {
    await expect(
      service.sendVerificationCode({
        ...mail,
        purpose: "registration",
        language: "ru",
        expiresInMinutes: 5,
      }),
    ).resolves.toEqual({ sent: true });
    expect(renderVerificationCode).toHaveBeenCalledWith({
      language: "ru",
      data: { purpose: "registration", code: mail.code, expiresInMinutes: 5 },
    });
    expect(mockSesSendEmail).toHaveBeenCalledTimes(1);
    expect(mockSesSendEmail).toHaveBeenCalledWith({
      from: "auth@example.com",
      to: mail.email,
      ...rendered,
    });
  });

  it("preserves the email change purpose for older callers", async () => {
    await service.sendVerificationCode(mail);
    expect(renderVerificationCode).toHaveBeenCalledWith({
      data: { code: mail.code, purpose: "email-change", expiresInMinutes: 10 },
    });
  });

  it("stops before delivery for invalid codes and failed renders", async () => {
    await expect(
      service.sendVerificationCode({ ...mail, code: "123" }),
    ).rejects.toThrow("Invalid verification code");
    expect(renderVerificationCode).not.toHaveBeenCalled();
    renderVerificationCode.mockRejectedValueOnce(
      new Error("Template unavailable"),
    );
    await expect(service.sendVerificationCode(mail)).rejects.toThrow(
      "Template unavailable",
    );
    expect(mockSesSendEmail).not.toHaveBeenCalled();
  });

  it("reports failure when SES does not accept the message", async () => {
    mockSesSendEmail.mockResolvedValue({});
    await expect(service.sendVerificationCode(mail)).rejects.toThrow(
      "could not be sent",
    );
  });
});

describe("notification send service", () => {
  it("keeps a waiting in-app notice out of immediate and provider delivery", async () => {
    const pending = createNotification({ variant: "in-app" });
    const service = createService({ findById: jest.fn(async () => pending) });
    await expect(service.send({ id: pending.id })).resolves.toBe(pending);
    await expect(service.sendNow({ id: pending.id })).resolves.toBeNull();
    expect(service.delete).not.toHaveBeenCalled();
    expect(service.provider).not.toHaveBeenCalled();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    (jest.requireMock("grammy").Bot as jest.Mock).mockImplementation(() => ({
      api: {
        editMessageCaption: mockTelegramEditMessageCaption,
        editMessageText: mockTelegramEditMessageText,
        sendDocument: mockTelegramSendDocument,
        sendMessage: mockTelegramSendMessage,
      },
    }));
  });

  /**
   * BDD Scenario: edit a Telegram photo menu.
   *
   * Given: a notification source message is a photo with a caption.
   * When: the shared Telegram editor receives a new menu state.
   * Then: it falls back from text editing to caption editing with the same keyboard.
   */
  it("edits a media caption when the Telegram message has no text", async () => {
    mockTelegramEditMessageText.mockRejectedValue(
      new Error("Bad Request: there is no text in the message to edit"),
    );
    mockTelegramEditMessageCaption.mockResolvedValue({ message_id: 10 });
    const service = createService();

    await service.telegramEditMessage({
      chatId: "chat-1",
      messageId: "10",
      text: "Аватар ассистента",
      interaction: {
        inline_keyboard: [[{ text: "Назад", callback_data: "back" }]],
      },
    });

    expect(mockTelegramEditMessageText).toHaveBeenCalled();
    expect(mockTelegramEditMessageCaption).toHaveBeenCalledWith(
      "chat-1",
      10,
      expect.objectContaining({
        caption: "Аватар ассистента",
        parse_mode: "MarkdownV2",
        reply_markup: {
          inline_keyboard: [[{ text: "Назад", callback_data: "back" }]],
        },
      }),
    );
  });

  /**
   * BDD Scenario: Missing notification is skipped
   *
   * Given a send request references a notification that no longer exists
   * When the notification send service processes the request
   * Then it returns null and does not call the provider
   */
  it("returns null without provider delivery when the notification is missing", async () => {
    const service = createService({
      findById: jest.fn().mockResolvedValue(null),
    });

    await expect(service.sendNow({ id: "missing-id" })).resolves.toBeNull();
    expect(service.provider).not.toHaveBeenCalled();
    expect(service.delete).not.toHaveBeenCalled();
    expect(notificationsToTemplatesFindMock).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Expired notification is skipped
   *
   * Given a new notification is older than the expiration timeout
   * When the notification send service processes the request
   * Then it deletes the notification best-effort, returns null, and does not call the provider
   */
  it("deletes and returns null without provider delivery when the notification is expired", async () => {
    const expiredNotification = createNotification({
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    });
    const service = createService({
      findById: jest.fn().mockResolvedValue(expiredNotification),
      delete: jest.fn().mockResolvedValue(expiredNotification),
    });

    await expect(
      service.sendNow({ id: expiredNotification.id }),
    ).resolves.toBeNull();
    expect(service.delete).toHaveBeenCalledWith({ id: expiredNotification.id });
    expect(service.provider).not.toHaveBeenCalled();
    expect(notificationsToTemplatesFindMock).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Valid notification is delivered
   *
   * Given a new non-expired notification is ready to send
   * When the notification send service processes the request
   * Then it keeps existing template lookup and provider delivery behavior
   */
  it("keeps provider delivery behavior for a valid new notification", async () => {
    const notification = createNotification();
    const sentNotification = createNotification({ status: "sent" });
    const service = createService({
      findById: jest.fn().mockResolvedValue(notification),
      provider: jest.fn().mockResolvedValue(sentNotification),
    });

    notificationsToTemplatesFindMock.mockResolvedValue([
      {
        notificationId: notification.id,
        templateId: "template-id",
      },
    ]);
    templateFindMock.mockResolvedValue([
      {
        id: "template-id",
        variant: "generate-email-agent-result-admin",
      },
    ]);

    await expect(service.sendNow({ id: notification.id })).resolves.toBe(
      sentNotification,
    );
    expect(service.provider).toHaveBeenCalledWith({
      method: "email",
      provider: "Amazon SES",
      id: notification.id,
      template: {
        id: "template-id",
        variant: "generate-email-agent-result-admin",
      },
    });
    expect(service.delete).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Blocked Telegram recipient is terminal
   *
   * Given a new notification is ready for Telegram delivery
   * When Telegram reports that the recipient blocked the bot
   * Then the notification is marked as error and returned without propagating the provider error
   */
  it("marks blocked Telegram recipient delivery as a terminal error", async () => {
    const notification = createNotification({ reciever: "5530000566" });
    const erroredNotification = createNotification({
      reciever: notification.reciever,
      status: "error",
    });
    const service = createService({
      findById: jest.fn().mockResolvedValue(notification),
      provider: jest
        .fn()
        .mockRejectedValue(
          new Error(
            "Call to 'sendMessage' failed! (403: Forbidden: bot was blocked by the user)",
          ),
        ),
      update: jest.fn().mockResolvedValue(erroredNotification),
    });

    notificationsToTemplatesFindMock.mockResolvedValue([
      {
        notificationId: notification.id,
        templateId: "template-id",
      },
    ]);
    templateFindMock.mockResolvedValue([
      {
        id: "template-id",
        variant: "generate-telegram-agent-result-user",
      },
    ]);

    await expect(service.sendNow({ id: notification.id })).resolves.toBe(
      erroredNotification,
    );
    expect(service.provider).toHaveBeenCalledWith({
      method: "telegram",
      provider: "Telegram",
      id: notification.id,
      template: {
        id: "template-id",
        variant: "generate-telegram-agent-result-user",
      },
    });
    expect(service.update).toHaveBeenCalledWith({
      id: notification.id,
      data: {
        ...notification,
        status: "error",
      },
    });
    expect(service.delete).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Stale Telegram topic falls back to the chat
   *
   * Given a new notification targets a thread Telegram no longer accepts
   * When Telegram rejects the delivery with a missing message thread
   * Then the notification is delivered again without the message thread id
   */
  it("retries Telegram delivery without the thread id when the topic is gone", async () => {
    const notification = createNotification({ reciever: "153077581" });
    const sentNotification = createNotification({
      reciever: notification.reciever,
      status: "sent",
      sourceSystemId: "5716",
    });
    const service = createService({
      findById: jest.fn().mockResolvedValue(notification),
      provider: jest
        .fn()
        .mockRejectedValueOnce(
          new Error(
            "Call to 'sendMessage' failed! (400: Bad Request: message thread not found)",
          ),
        )
        .mockResolvedValueOnce(sentNotification),
    });

    notificationsToTemplatesFindMock.mockResolvedValue([
      {
        notificationId: notification.id,
        templateId: "template-id",
      },
    ]);
    templateFindMock.mockResolvedValue([
      {
        id: "template-id",
        variant: "generate-telegram-social-module-message-created",
      },
    ]);

    await expect(service.sendNow({ id: notification.id })).resolves.toBe(
      sentNotification,
    );
    expect(service.provider).toHaveBeenCalledTimes(2);
    expect(service.provider).toHaveBeenLastCalledWith(
      expect.objectContaining({
        method: "telegram",
        id: notification.id,
        dropMessageThreadId: true,
      }),
    );
    expect(service.update).not.toHaveBeenCalled();
  });

  it("keeps a conversation addressed to a deleted Telegram topic out of the parent group", async () => {
    const notification = createNotification({
      reciever: "-9001",
      data: {
        telegramTopicRequired: true,
        socialModule: { thread: { sourceSystemId: "42" } },
      },
    });
    const service = createService({
      findById: jest.fn().mockResolvedValue(notification),
      update: jest.fn(),
      provider: jest
        .fn()
        .mockRejectedValue(new Error("Bad Request: message thread not found")),
    });
    notificationsToTemplatesFindMock.mockResolvedValue([
      { notificationId: notification.id, templateId: "t" },
    ]);
    templateFindMock.mockResolvedValue([
      { id: "t", variant: "generate-telegram-social-module-message-created" },
    ]);
    await expect(service.sendNow({ id: notification.id })).rejects.toThrow(
      "message thread not found",
    );
    expect(service.provider).toHaveBeenCalledTimes(1);
    expect(service.update).not.toHaveBeenCalled();
  });

  it("does not send if a conversation template omits the required Telegram topic", async () => {
    const notification = createNotification({
      reciever: "-42",
      data: {
        telegramTopicRequired: true,
        socialModule: { thread: { sourceSystemId: "72" } },
      },
    });
    const service = Object.assign(Object.create(Service.prototype), {
      findById: jest.fn().mockResolvedValue(notification),
    }) as Service;
    (templateApi.render as jest.Mock).mockResolvedValue(
      JSON.stringify({ method: "sendMessage", props: ["Text", {}] }),
    );
    await expect(
      service.provider({
        method: "telegram",
        provider: "Telegram",
        id: notification.id,
        template: { id: "t" } as never,
      }),
    ).rejects.toThrow("Telegram topic binding");
    expect(mockTelegramSendMessage).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Thread id is stripped on the retry delivery
   *
   * Given a rendered Telegram template carries a message thread id
   * When the provider is asked to drop the message thread id
   * Then the Telegram message is sent to the chat without that option
   */
  it("omits the rendered message thread id when asked to drop it", async () => {
    const notification = createNotification({ reciever: "153077581" });
    const sentNotification = createNotification({
      ...notification,
      status: "sent",
      sourceSystemId: "5716",
    });
    const service = Object.assign(Object.create(Service.prototype), {
      findById: jest.fn().mockResolvedValue(notification),
      update: jest.fn().mockResolvedValue(sentNotification),
    }) as Service;

    mockTelegramSendMessage.mockResolvedValue({ message_id: 5716 });
    (templateApi.render as jest.Mock).mockResolvedValue(
      JSON.stringify({
        method: "sendMessage",
        props: ["Ответ агента", { message_thread_id: 114703 }],
      }),
    );

    await expect(
      service.provider({
        method: "telegram",
        provider: "Telegram",
        id: notification.id,
        template: {
          id: "template-id",
          variant: "generate-telegram-social-module-message-created",
        } as any,
        dropMessageThreadId: true,
      }),
    ).resolves.toBe(sentNotification);

    expect(mockTelegramSendMessage).toHaveBeenCalledWith(
      notification.reciever,
      expect.any(String),
      expect.not.objectContaining({ message_thread_id: expect.anything() }),
    );
  });

  /**
   * BDD Scenario: Error notification is skipped
   *
   * Given a notification was already marked as an error
   * When the notification send service processes the request again
   * Then it returns the notification without template lookup or provider delivery
   */
  it("skips delivery when the notification is already marked as error", async () => {
    const erroredNotification = createNotification({ status: "error" });
    const service = createService({
      findById: jest.fn().mockResolvedValue(erroredNotification),
    });

    await expect(service.sendNow({ id: erroredNotification.id })).resolves.toBe(
      erroredNotification,
    );
    expect(service.provider).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
    expect(service.delete).not.toHaveBeenCalled();
    expect(notificationsToTemplatesFindMock).not.toHaveBeenCalled();
    expect(templateFindMock).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Non-blocked provider failure is preserved
   *
   * Given a new notification is ready for Telegram delivery
   * When the provider fails for a reason other than a blocked recipient
   * Then the original error is propagated and the notification is not marked as error
   */
  it("propagates unrelated Telegram provider errors without marking the notification as error", async () => {
    const notification = createNotification({ reciever: "5530000566" });
    const service = createService({
      findById: jest.fn().mockResolvedValue(notification),
      provider: jest
        .fn()
        .mockRejectedValue(
          new Error(
            "Call to 'sendMessage' failed! (500: Internal Server Error)",
          ),
        ),
    });

    notificationsToTemplatesFindMock.mockResolvedValue([
      {
        notificationId: notification.id,
        templateId: "template-id",
      },
    ]);
    templateFindMock.mockResolvedValue([
      {
        id: "template-id",
        variant: "generate-telegram-agent-result-user",
      },
    ]);

    await expect(service.sendNow({ id: notification.id })).rejects.toThrow(
      "Internal Server Error",
    );
    expect(service.provider).toHaveBeenCalledWith({
      method: "telegram",
      provider: "Telegram",
      id: notification.id,
      template: {
        id: "template-id",
        variant: "generate-telegram-agent-result-user",
      },
    });
    expect(service.update).not.toHaveBeenCalled();
    expect(service.delete).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Telegram media URL fetch failures are retried as uploads
   *
   * Given Telegram rejects a media URL because it cannot fetch readable content
   * When the notification service classifies the delivery error
   * Then it treats both curl and empty media failures as retriable upload-fallback cases
   */
  it("treats Telegram empty webpage media as a retriable upload fallback error", () => {
    const service = createService() as unknown as {
      isTelegramWebpageMediaFetchFailed: (error: unknown) => boolean;
    };

    expect(
      service.isTelegramWebpageMediaFetchFailed(
        new Error(
          "Call to 'sendMediaGroup' failed! (400: Bad Request: WEBPAGE_CURL_FAILED)",
        ),
      ),
    ).toBe(true);
    expect(
      service.isTelegramWebpageMediaFetchFailed(
        new Error(
          "Call to 'sendMediaGroup' failed! (400: Bad Request: failed to send message #1 with the error message \"WEBPAGE_MEDIA_EMPTY\")",
        ),
      ),
    ).toBe(true);
    expect(
      service.isTelegramWebpageMediaFetchFailed(
        new Error("Call to 'sendMessage' failed! (500: Internal Server Error)"),
      ),
    ).toBe(false);
  });

  /**
   * BDD Scenario: A single text attachment is delivered as a Telegram document
   *
   * Given a Telegram notification contains one reachable TXT attachment
   * When the provider sends that notification
   * Then it uses sendDocument instead of an invalid one-item media group
   */
  it.each(["image/png", "application/pdf"])(
    "uploads a private %s as the original Telegram document",
    async (mimeType) => {
      const notification = createNotification({ reciever: "132" });
      const service = Object.assign(Object.create(Service.prototype), {
        findById: jest.fn().mockResolvedValue(notification),
        update: jest.fn().mockResolvedValue(notification),
      }) as Service;
      const name =
        mimeType === "application/pdf" ? "receipt.pdf" : "original.png";
      const file = { bytes: Buffer.from("file bytes"), name, mimeType };
      const read = jest.fn().mockResolvedValue(file);
      Object.defineProperty(service, "modules", {
        value: {
          fileStorage: { file: { privateContent: { findById: read } } },
        },
      });
      notification.attachments = [
        service.telegramDocument(
          notification.id,
          notification.reciever,
          "file-id",
        ),
      ];
      (templateApi.render as jest.Mock).mockResolvedValue(
        JSON.stringify({
          method: "sendMessage",
          props: ["File attached", { message_thread_id: 7 }],
        }),
      );
      mockTelegramSendDocument.mockResolvedValue({ message_id: 123 });
      const request = {
        method: "telegram" as const,
        provider: "Telegram" as const,
        id: notification.id,
        template: { id: "template" } as any,
      };
      await service.provider(request);
      expect(jest.requireMock("grammy").InputFile).toHaveBeenCalledWith(
        file.bytes,
        name,
      );
      expect(mockTelegramSendDocument).toHaveBeenCalledWith(
        "132",
        expect.anything(),
        expect.objectContaining({ message_thread_id: 7 }),
      );
      notification.reciever = "133";
      await expect(service.provider(request)).rejects.toThrow(
        "Invalid document delivery",
      );
      expect(read).toHaveBeenCalledTimes(1);
    },
  );

  it("binds multiple private files to the Telegram message with the decision button", async () => {
    const notification = createNotification({ reciever: "132" });
    const service = Object.assign(Object.create(Service.prototype), {
      findById: jest.fn().mockResolvedValue(notification),
      update: jest.fn().mockResolvedValue(notification),
    }) as Service;
    const read = jest.fn((input: { id: string }) =>
      Promise.resolve({ bytes: Buffer.from("file"), name: input.id + ".pdf" }),
    );
    Object.defineProperty(service, "modules", {
      value: {
        fileStorage: { file: { privateContent: { findById: read } } },
      },
    });
    notification.attachments = ["first", "second"].map((id) =>
      service.telegramDocument(notification.id, notification.reciever, id),
    );
    const keyboard = {
      inline_keyboard: [[{ text: "Approve", callback_data: "approve" }]],
    };
    (templateApi.render as jest.Mock).mockResolvedValue(
      JSON.stringify({
        method: "sendMessage",
        props: ["Files attached", { reply_markup: keyboard }],
      }),
    );
    mockTelegramSendDocument
      .mockResolvedValueOnce({ message_id: 10 })
      .mockResolvedValueOnce({ message_id: 11 });

    await service.provider({
      method: "telegram",
      provider: "Telegram",
      id: notification.id,
      template: { id: "template" } as any,
    });

    expect(mockTelegramSendDocument).toHaveBeenCalledTimes(2);
    expect(mockTelegramSendDocument).toHaveBeenLastCalledWith(
      "132",
      expect.anything(),
      expect.objectContaining({ reply_markup: keyboard }),
    );
    expect(service.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sourceSystemId: "11",
          data: expect.objectContaining({
            telegramReplyMessageIds: ["10", "11"],
          }),
        }),
      }),
    );
  });

  it("keeps the Telegram IDs of each chunk of the reply text", async () => {
    const notification = createNotification({ reciever: "132" });
    const service = Object.assign(Object.create(Service.prototype), {
      findById: jest.fn().mockResolvedValue(notification),
      update: jest.fn().mockResolvedValue(notification),
    }) as Service;
    (templateApi.render as jest.Mock).mockResolvedValue(
      JSON.stringify({
        method: "sendMessage",
        props: ["reply ".repeat(800)],
      }),
    );
    mockTelegramSendMessage
      .mockResolvedValueOnce({ message_id: 20 })
      .mockResolvedValueOnce({ message_id: 21 });

    await service.provider({
      method: "telegram",
      provider: "Telegram",
      id: notification.id,
      template: { id: "template" } as any,
    });

    expect(mockTelegramSendMessage).toHaveBeenCalledTimes(2);
    expect(service.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sourceSystemId: "21",
          data: expect.objectContaining({
            telegramReplyMessageIds: ["20", "21"],
          }),
        }),
      }),
    );
  });

  /**
   * Given a stored attachment, when Telegram cannot read its public URL,
   * then both the availability check and the upload use the guarded transport.
   */
  it.each([
    "https://cdn.example.test/note.txt",
    "http://127.0.0.1:4000/public/files/note.txt",
  ])("retries a Telegram document as bytes from %s", async (url) => {
    const notification = createNotification({
      reciever: "123",
      attachments: [{ type: "document", url }],
    });
    const service = Object.assign(Object.create(Service.prototype), {
      findById: jest.fn().mockResolvedValue(notification),
      update: jest.fn().mockResolvedValue(notification),
    }) as Service;
    mockDownload
      .mockResolvedValueOnce(new Response(null))
      .mockResolvedValueOnce(new Response("note"));
    mockTelegramSendDocument
      .mockRejectedValueOnce(new Error("WEBPAGE_CURL_FAILED"))
      .mockResolvedValueOnce({ message_id: 321 });
    (templateApi.render as jest.Mock).mockResolvedValue(
      JSON.stringify({ method: "sendMessage", props: ["Document", {}] }),
    );
    await service.provider({
      method: "telegram",
      provider: "Telegram",
      id: notification.id,
      template: { id: "template" } as never,
    });
    expect(
      mockDownload.mock.calls.map(([target, method]) => [target, method]),
    ).toEqual([
      [url, "HEAD"],
      [url, "GET"],
    ]);
    expect(jest.requireMock("grammy").InputFile).toHaveBeenCalledWith(
      new TextEncoder().encode("note"),
      "note.txt",
    );
  });

  it("rechecks the destination when the Telegram upload redirects after a successful HEAD", async () => {
    const notification = createNotification({
      reciever: "123",
      attachments: [
        { type: "document", url: "https://cdn.example.test/public/note.txt" },
      ],
    });
    const service = Object.assign(Object.create(Service.prototype), {
      findById: jest.fn().mockResolvedValue(notification),
      update: jest.fn(),
    }) as Service;
    mockDownload
      .mockResolvedValueOnce(new Response(null))
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: "https://10.2.3.4/public/note.txt" },
        }),
      );
    mockTelegramSendDocument.mockRejectedValueOnce(
      new Error("WEBPAGE_CURL_FAILED"),
    );
    (templateApi.render as jest.Mock).mockResolvedValue(
      JSON.stringify({ method: "sendMessage", props: ["Document", {}] }),
    );
    await expect(
      service.provider({
        method: "telegram",
        provider: "Telegram",
        id: notification.id,
        template: { id: "template" } as never,
      }),
    ).rejects.toThrow("public addresses only");
    expect(mockDownload).toHaveBeenCalledTimes(2);
    expect(jest.requireMock("grammy").InputFile).not.toHaveBeenCalled();
    expect(mockTelegramSendDocument).toHaveBeenCalledTimes(1);
  });

  it("keeps the message but omits an attachment pointing to a private server", async () => {
    const notification = createNotification({
      reciever: "123",
      attachments: [
        { type: "document", url: "http://10.2.3.4/public/files/note.txt" },
      ],
    });
    const service = Object.assign(Object.create(Service.prototype), {
      findById: jest.fn().mockResolvedValue(notification),
      update: jest.fn().mockResolvedValue(notification),
    }) as Service;
    mockTelegramSendMessage.mockResolvedValue({ message_id: 123 });
    (templateApi.render as jest.Mock).mockResolvedValue(
      JSON.stringify({ method: "sendMessage", props: ["Document", {}] }),
    );
    await service.provider({
      method: "telegram",
      provider: "Telegram",
      id: notification.id,
      template: { id: "template" } as never,
    });
    expect(mockDownload).not.toHaveBeenCalled();
    expect(mockTelegramSendDocument).not.toHaveBeenCalled();
    expect(mockTelegramSendMessage).toHaveBeenCalledTimes(1);
  });

  it("sends one TXT attachment as a Telegram document", async () => {
    const notification = createNotification({
      reciever: "-100123",
      attachments: [
        {
          type: "document",
          url: "https://cdn.example.test/knowledge.txt",
        },
      ],
    });
    const sentNotification = createNotification({
      ...notification,
      status: "sent",
      sourceSystemId: "321",
    });
    const service = Object.assign(Object.create(Service.prototype), {
      findById: jest.fn().mockResolvedValue(notification),
      update: jest.fn().mockResolvedValue(sentNotification),
    }) as Service;
    mockDownload.mockResolvedValue(new Response(null));
    mockTelegramSendDocument.mockResolvedValue({ message_id: 321 });
    (templateApi.render as jest.Mock).mockResolvedValue(
      JSON.stringify({
        method: "sendMessage",
        props: ["Knowledge-документ", { message_thread_id: 77 }],
      }),
    );

    await expect(
      service.provider({
        method: "telegram",
        provider: "Telegram",
        id: notification.id,
        template: {
          id: "template-id",
          variant: "generate-telegram-agent-result-user",
        } as any,
      }),
    ).resolves.toBe(sentNotification);

    expect(mockTelegramSendDocument).toHaveBeenCalledWith(
      notification.reciever,
      notification.attachments?.[0].url,
      expect.objectContaining({
        caption: expect.any(String),
        message_thread_id: 77,
      }),
    );
    expect(service.update).toHaveBeenCalledWith({
      id: notification.id,
      data: expect.objectContaining({
        sourceSystemId: "321",
        status: "sent",
      }),
    });
    expect(mockTelegramSendMessage).not.toHaveBeenCalled();

    expect(mockDownload).toHaveBeenCalledWith(
      notification.attachments?.[0].url,
      "HEAD",
      expect.any(AbortSignal),
    );
  });
  it("does not mark an unconfirmed provider delivery as sent", async () => {
    const notification = createNotification({
      reciever: "12345",
      status: "sending",
    });
    const service = Object.assign(Object.create(Service.prototype), {
      findById: jest.fn().mockResolvedValue(notification),
      update: jest.fn(),
    }) as Service;
    (templateApi.render as jest.Mock).mockResolvedValue(
      JSON.stringify({
        method: "sendMessage",
        props: ["Text", { parse_mode: "HTML" }],
      }),
    );
    mockTelegramSendMessage.mockResolvedValue({});
    await expect(
      service.provider({
        id: notification.id,
        method: "telegram",
        provider: "Telegram",
        template: { id: "template-id", variant: "content-telegram" } as any,
      }),
    ).rejects.toThrow("not accepted");
    expect(service.update).not.toHaveBeenCalled();
  });
  it.each([
    {
      method: "sendMessage",
      props: ["x".repeat(4001), { parse_mode: "HTML" }],
    },
    { method: "sendPhoto", props: ["https://example.invalid/image.png"] },
    { method: "sendMessage", props: ["", { parse_mode: "HTML" }] },
  ])(
    "keeps custom bounded templates to one physical text message",
    async (rendered) => {
      const notification = createNotification({
        reciever: "12345",
        status: "sending",
      });
      const service = Object.assign(Object.create(Service.prototype), {
        findById: jest.fn().mockResolvedValue(notification),
        update: jest.fn(),
      }) as Service;
      (templateApi.render as jest.Mock).mockResolvedValue(
        JSON.stringify(rendered),
      );
      await expect(
        service.provider({
          id: notification.id,
          method: "telegram",
          provider: "Telegram",
          template: {
            id: "template-id",
            variant: "project-security-telegram",
          } as any,
          singleMessage: true,
        }),
      ).rejects.toThrow("Bounded delivery requires one text message");
      expect(mockTelegramSendMessage).not.toHaveBeenCalled();
      expect(mockTelegramSendDocument).not.toHaveBeenCalled();
      expect(service.update).not.toHaveBeenCalled();
    },
  );
});
