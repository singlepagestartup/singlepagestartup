jest.mock("@sps/shared-backend-api", () => ({
  withConsistencyTransaction: async (
    _db: unknown,
    operation: () => Promise<unknown>,
  ) => operation(),
}));
jest.mock("@sps/shared-backend-database-config", () => ({
  getDrizzle: () => ({
    transaction: async (operation: (db: unknown) => Promise<unknown>) =>
      operation({}),
  }),
}));
/**
 * BDD Suite: rbac social message create author relation.
 *
 * Given: action logging can process a successful message create response immediately.
 * When: the subject creates a message in a chat thread.
 * Then: the message author relation exists before the handler returns the response.
 */

const mockSocialModuleProfilesToMessagesCreate = jest.fn();
const mockSocialModuleMessageCreate = jest.fn();
const mockSocialModuleChatsToMessagesCreate = jest.fn();
const mockSocialModuleThreadsToMessagesCreate = jest.fn();
const mockSocialModuleMessagesToFilesCreate = jest.fn();
const mockFileStorageFileCreate = jest.fn();

jest.mock("@sps/shared-utils", () => {
  return {
    ...jest.requireActual("@sps/shared-utils"),
    AUDIO_TRANSCRIPTION_LEGACY_METADATA_KEY: "telegramVoiceTranscription",
    AUDIO_TRANSCRIPTION_ACTION_TYPE: "audio_transcription_completed",
    AUDIO_TRANSCRIPTION_DEFAULT_MODEL: "gpt-4o-transcribe",
    AUDIO_TRANSCRIPTION_MAX_BYTES: 25 * 1024 * 1024,
    AUDIO_TRANSCRIPTION_METADATA_KEY: "audioTranscription",
    OPEN_AI_TRANSCRIPTION_MODEL: undefined,
    RBAC_JWT_SECRET: "jwt-secret",
    RBAC_SECRET_KEY: "rbac-secret",
    assertSupportedChatAttachments:
      jest.requireActual("@sps/shared-utils").assertSupportedChatAttachments,
  };
});

jest.mock("@sps/backend-utils", () => {
  return {
    ...jest.requireActual("@sps/backend-utils"),
    getHttpErrorType: (error: Error) => ({
      status: 400,
      message: error.message,
      details: null,
    }),
    logger: {
      error: jest.fn(),
    },
  };
});

jest.mock("@sps/social/relations/profiles-to-messages/sdk/server", () => {
  return {
    api: {
      create: (...args: unknown[]) =>
        mockSocialModuleProfilesToMessagesCreate(...args),
    },
  };
});

jest.mock("@sps/social/models/message/sdk/server", () => {
  return {
    api: {
      create: (...args: unknown[]) => mockSocialModuleMessageCreate(...args),
    },
  };
});

jest.mock("@sps/social/relations/chats-to-messages/sdk/server", () => {
  return {
    api: {
      create: (...args: unknown[]) =>
        mockSocialModuleChatsToMessagesCreate(...args),
    },
  };
});

jest.mock("@sps/social/relations/threads-to-messages/sdk/server", () => {
  return {
    api: {
      create: (...args: unknown[]) =>
        mockSocialModuleThreadsToMessagesCreate(...args),
    },
  };
});

jest.mock(
  "@sps/social/relations/messages-to-file-storage-module-files/sdk/server",
  () => {
    return {
      api: {
        create: (...args: unknown[]) =>
          mockSocialModuleMessagesToFilesCreate(...args),
      },
    };
  },
);

jest.mock("@sps/file-storage/models/file/sdk/server", () => {
  return {
    api: {
      create: (...args: unknown[]) => mockFileStorageFileCreate(...args),
    },
  };
});

import { TelegramMessageDelivery } from "../../../../../../../../../service/startup/telegram/message-delivery";
import { Handler } from "./index";

function createContext(
  events: string[],
  data: Record<string, unknown> = {
    description: "Hello",
  },
) {
  const formData = new FormData();

  formData.set("data", JSON.stringify(data));

  return {
    req: {
      header: jest.fn(),
      param: (name: string) => {
        return {
          id: "subject-1",
          socialModuleProfileId: "profile-1",
          socialModuleChatId: "chat-1",
          socialModuleThreadId: "thread-1",
        }[name];
      },
      formData: jest.fn().mockResolvedValue(formData),
    },
    get: jest.fn(),
    header: jest.fn(),
    json: jest.fn((payload: unknown) => {
      events.push("response");

      return payload;
    }),
  } as any;
}

function createService() {
  return {
    repository: {
      withChatSettingsLock: (_id: string, operation: () => Promise<unknown>) =>
        operation(),
    },
    chatHistoryRead: { telegramMessageBySource: jest.fn() },
    permissionVisibility: {
      readableChatMessageIds: jest.fn(async (_scope, ids) => new Set(ids)),
    },
    protectedContent: { grants: jest.fn().mockResolvedValue({ links: [] }) },
    wakeMessage: jest.fn(),
    messageDelivery: { handleTelegramRequest: jest.fn() },
    customerWork: {
      assertChatAccess: jest.fn(),
      chatAccess: jest
        .fn()
        .mockResolvedValue(new Map([["chat-1", "ordinary"]])),
      messageFromThread: jest.fn().mockResolvedValue(null),
      sendEmployeeTraining: jest.fn(),
      orderSupport: { send: jest.fn() },
    },
    socialModuleChatLifecycleAssertThreadBelongsToChat: jest
      .fn()
      .mockResolvedValue(undefined),
    module: {
      identity: { find: jest.fn().mockResolvedValue([{ id: "tg-identity" }]) },
      subjectsToIdentities: {
        find: jest
          .fn()
          .mockResolvedValue([
            { id: "ownership", subjectId: "subject-1", variant: "default" },
          ]),
      },
    },
    modules: {
      notification: {
        notification: { findTelegramReplyDelivery: jest.fn() },
      },
      social: {
        message: {
          find: jest.fn().mockResolvedValue([]),
          create: (...args: unknown[]) =>
            mockSocialModuleMessageCreate(...args),
        },
        profilesToMessages: {
          create: (...args: unknown[]) =>
            mockSocialModuleProfilesToMessagesCreate(...args),
        },
        chatsToMessages: {
          find: jest.fn().mockResolvedValue([{ id: "chat-placement" }]),
          create: (...args: unknown[]) =>
            mockSocialModuleChatsToMessagesCreate(...args),
        },
        threadsToMessages: {
          find: jest.fn().mockResolvedValue([{ id: "thread-placement" }]),
          create: (...args: unknown[]) =>
            mockSocialModuleThreadsToMessagesCreate(...args),
        },
        chat: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: "chat-1", variant: "ai-chat" }),
        },
        thread: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: "thread-1", metadata: {} }),
        },
        profilesToChats: {
          find: jest.fn().mockResolvedValue([
            {
              chatId: "chat-1",
              profileId: "profile-1",
            },
          ]),
        },
        profile: {
          findById: jest.fn().mockResolvedValue({
            id: "assistant-profile",
            variant: "artificial-intelligence",
          }),
        },
        messagesToFileStorageModuleFiles: {
          create: (...args: unknown[]) =>
            mockSocialModuleMessagesToFilesCreate(...args),
          find: jest.fn().mockResolvedValue([]),
        },
      },
    },
  } as any;
}

describe("Given: rbac social message create author relation", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockSocialModuleMessageCreate.mockResolvedValue({
      id: "message-1",
      description: "Hello",
    });
    mockSocialModuleChatsToMessagesCreate.mockResolvedValue({});
    mockSocialModuleThreadsToMessagesCreate.mockResolvedValue({});
    mockSocialModuleProfilesToMessagesCreate.mockResolvedValue({});
    mockSocialModuleMessagesToFilesCreate.mockResolvedValue({});
    mockFileStorageFileCreate.mockResolvedValue({});
  });

  it("rejects an outsider before reading the message or storing its files", async () => {
    const service = createService();
    service.modules.social.profilesToChats.find.mockResolvedValue([]);
    service.socialModuleChatLifecycleIsSubjectAdmin = jest
      .fn()
      .mockResolvedValue(false);
    const events: string[] = [];
    const context = createContext(events);
    const form = await context.req.formData();
    form.append(
      "files",
      new File(["# Private notes"], "private.md", { type: "text/markdown" }),
    );
    const request = new Request("http://localhost", {
      method: "POST",
      body: form,
    });
    context.req.formData = () => request.formData();

    await expect(
      new Handler(service).execute(context, jest.fn()),
    ).rejects.toThrow(
      "Requested social-module chat does not belong to profile",
    );
    expect(request.bodyUsed).toBe(false);
    expect(mockFileStorageFileCreate).not.toHaveBeenCalled();
    expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
    expect(service.wakeMessage).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it("uses human support without starting a workflow or dispatching an AI reaction", async () => {
    const service = createService();
    const context = createContext([]);
    context.get.mockReturnValue(true);
    service.customerWork.orderSupport.send.mockResolvedValue({
      id: "support-message",
      variant: "customer-work",
    });
    const response = await new Handler(service).execute(context, jest.fn());

    expect(service.customerWork.orderSupport.send).toHaveBeenCalledWith({
      customerId: "subject-1",
      profileId: "profile-1",
      chatId: "chat-1",
      threadId: "thread-1",
      text: "Hello",
      sourceSystemId: undefined,
      attachments: [],
    });
    expect(service.customerWork.messageFromThread).not.toHaveBeenCalled();
    expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
    expect(context.header).toHaveBeenCalledWith(
      "X-SPS-SKIP-ACTION-LOGGER",
      "1",
    );
    expect(response).toMatchObject({
      data: { id: "support-message", authorProfileIds: ["profile-1"] },
    });
  });

  it("does not return or requeue a previous message through its retry key", async () => {
    const service = createService();
    service.modules.social.chat.findById.mockResolvedValue({
      id: "chat-1",
      variant: "default",
    });
    service.chatHistoryRead.chatHistory = async () => ({
      after: new Date(1000),
    });
    service.modules.social.message.find.mockResolvedValue([
      {
        id: "previous",
        sourceSystemId: "previous-key",
        description: "private",
      },
    ]);
    service.permissionVisibility.readableChatMessageIds = async () => new Set();
    service.modules.social.chatsToMessages.find.mockResolvedValue([
      { variant: "default", messageId: "previous", createdAt: new Date(100) },
    ]);
    service.modules.social.threadsToMessages.find.mockResolvedValue([
      { threadId: "thread-1", messageId: "previous" },
    ]);
    const events: string[] = [];
    const context = createContext(events, { sourceSystemId: "previous-key" });
    await expect(
      new Handler(service).execute(context, jest.fn()),
    ).rejects.toThrow("The message is unavailable in this chat");
    expect(events).toEqual([]);
    expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
    expect(service.wakeMessage).not.toHaveBeenCalled();
  });

  it("uses the linked customer's workflow before writing an ordinary Social message", async () => {
    const service = createService();
    service.customerWork.messageFromThread.mockResolvedValue({
      id: "workflow-message",
    });
    const context = createContext([], {
      description: "Hello",
      sourceSystemId: "482",
    });
    const response = await new Handler(service).execute(context, jest.fn());

    expect(service.customerWork.messageFromThread).toHaveBeenCalledWith({
      customerId: "subject-1",
      chatId: "chat-1",
      threadId: "thread-1",
      profileId: "profile-1",
      text: "Hello",
      sourceSystemId: "482",
      hasAttachments: false,
    });
    expect(response).toEqual({
      data: {
        id: "workflow-message",
        authorProfileIds: ["profile-1"],
        attachments: [],
      },
    });
    expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
  });

  it("records one Telegram message for concurrent requests and rejects a different message with the same source ID", async () => {
    const service = createService();
    let tail = Promise.resolve();
    service.repository.withChatSettingsLock = (
      _id: string,
      operation: () => Promise<unknown>,
    ) => {
      const current = tail.then(operation);
      tail = current.then(
        () => undefined,
        () => undefined,
      );
      return current;
    };
    const social = service.modules.social;
    social.chat.findById.mockResolvedValue({
      id: "chat-1",
      variant: "telegram",
    });
    let saved: { id: string; description: string } | undefined;
    mockSocialModuleMessageCreate.mockImplementation(async ({ data }) => ({
      id: "incoming",
      ...data,
    }));
    mockSocialModuleProfilesToMessagesCreate.mockImplementation(async () => {
      saved = await mockSocialModuleMessageCreate.mock.results[0].value;
      return {};
    });
    service.chatHistoryRead.telegramMessageBySource.mockImplementation(
      async () => saved && { id: saved.id, inThread: true },
    );
    social.message.findById = jest.fn(async () => saved);
    social.profilesToMessages.find = jest.fn(async () =>
      saved ? [{ profileId: "profile-1" }] : [],
    );
    const handler = new Handler(service);
    const message = {
      sourceSystemId: "471",
      description: "Hello from Telegram",
    };

    const first = createContext([], message);
    const replay = createContext([], message);
    const results = await Promise.all([
      handler.execute(first, jest.fn()),
      handler.execute(replay, jest.fn()),
    ]);

    expect(results).toEqual([
      expect.objectContaining({
        data: expect.objectContaining({ id: "incoming" }),
      }),
      expect.objectContaining({
        data: expect.objectContaining({ id: "incoming" }),
      }),
    ]);
    expect(mockSocialModuleMessageCreate).toHaveBeenCalledTimes(1);
    expect(mockSocialModuleChatsToMessagesCreate).toHaveBeenCalledTimes(1);
    expect(mockSocialModuleThreadsToMessagesCreate).toHaveBeenCalledTimes(1);
    expect(
      [first, replay].filter((context) =>
        context.header.mock.calls.some(
          ([name]: string[]) => name === "X-SPS-SKIP-ACTION-LOGGER",
        ),
      ),
    ).toHaveLength(1);
    const conflict = createContext([], {
      ...message,
      description: "Different text",
    });
    await expect(handler.execute(conflict, jest.fn())).rejects.toThrow(
      "belongs to another message",
    );
    expect(mockSocialModuleMessageCreate).toHaveBeenCalledTimes(1);
  });

  it.each(["telegram", "ai-chat"])(
    "loads the saved attachment for a replay of an audio message in %s",
    async (variant) => {
      const service = createService();
      const saved = {
        id: "incoming-voice",
        description: "",
        metadata: {
          audioTranscription: { status: "failed", error: { retryable: true } },
        },
      };
      const file = { id: "voice", file: "voice.ogg", mimeType: "audio/ogg" };
      service.chatHistoryRead.telegramMessageBySource.mockResolvedValue({
        id: saved.id,
        inThread: true,
      });
      service.modules.social.chat.findById.mockResolvedValue({
        id: "chat-1",
        variant,
      });
      service.modules.social.message.find.mockResolvedValue([saved]);
      service.modules.social.message.findById = jest
        .fn()
        .mockResolvedValue(saved);
      service.modules.social.chatsToMessages.find.mockResolvedValue([
        { messageId: saved.id },
      ]);
      service.modules.social.threadsToMessages.find.mockResolvedValue([
        { messageId: saved.id },
      ]);
      service.modules.social.profilesToMessages.find = jest
        .fn()
        .mockResolvedValue([{ profileId: "profile-1" }]);
      service.modules.social.messagesToFileStorageModuleFiles.find.mockResolvedValue(
        [{ fileStorageModuleFileId: file.id, orderIndex: 0 }],
      );
      service.modules.fileStorage = {
        file: { find: jest.fn().mockResolvedValue([file]) },
      };
      const handler = new Handler(service);
      const transcription = jest.spyOn(
        handler.audioTranscriptionService,
        "prepareAndRun",
      );
      transcription.mockResolvedValue({
        ...saved,
        metadata: { audioTranscription: { status: "processing" } },
      } as never);

      const context = createContext([], {
        sourceSystemId: "469",
        description: "",
      });
      const result = await handler.execute(context, jest.fn());

      expect(transcription).toHaveBeenCalledWith(
        expect.objectContaining({
          fileStorageModuleFiles: [file],
          socialModuleMessage: saved,
        }),
      );
      expect(result).toMatchObject({
        data: {
          id: saved.id,
          metadata: { audioTranscription: { status: "processing" } },
        },
      });
      expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["1234", true, "social-prompt"],
    ["1234", false, null],
    ["-1001234", true, null],
  ])(
    "normalizes a native Telegram quote for chat %s with matching thread %s",
    async (account, placed, replyToMessageId) => {
      const service = createService();
      const { social, notification } = service.modules;
      social.chat.findById.mockResolvedValue({
        id: "chat-1",
        variant: "telegram",
        sourceSystemId: account,
      });
      if (!placed) {
        social.threadsToMessages.find.mockResolvedValue([]);
      }
      notification.notification.findTelegramReplyDelivery.mockResolvedValue({
        id: "social-prompt",
        status: "sent",
        reciever: "1234",
        sourceSystemId: "79",
        data: { telegramReplyMessageIds: ["78", "79"] },
      });
      service.customerWork.messageFromThread.mockResolvedValue({ id: "saved" });
      const context = createContext([], {
        description: "Подтверждаю",
        sourceSystemId: "80",
        telegramReplyToMessageId: "78",
      });

      await expect(
        new Handler(service).execute(context, jest.fn()),
      ).resolves.toMatchObject({
        data: { id: "saved" },
      });
      expect(service.customerWork.messageFromThread).toHaveBeenCalledWith(
        expect.objectContaining({
          text: "Подтверждаю",
          sourceSystemId: "80",
          replyToMessageId,
        }),
      );
      expect(
        service.customerWork.messageFromThread.mock.calls[0][0],
      ).not.toHaveProperty("telegramReplyToMessageId");
      if (account === "1234") {
        expect(
          notification.notification.findTelegramReplyDelivery,
        ).toHaveBeenCalledWith({
          recipient: "1234",
          messageId: "78",
        });
      } else {
        expect(
          notification.notification.findTelegramReplyDelivery,
        ).not.toHaveBeenCalled();
      }
    },
  );

  it.each([
    [
      "voice.wav",
      "audio/wav",
      "524946462600000057415645666d74201000000001000100401f0000803e00000200100064617461020000000000",
    ],
    [
      "clip.mp4",
      "video/mp4",
      "000000186674797069736f6d0000000069736f6d6d703432",
    ],
  ])(
    "accepts a %s attachment in ordinary AI chat and links the uploaded file to its message",
    async (name, type, hex) => {
      const service = createService();
      const context = createContext([], { description: "" });
      const form = await context.req.formData();
      const file = new File([Buffer.from(hex, "hex")], name, { type });
      form.append("files", file);
      const storedFile = {
        id: "media-file",
        file: `/uploads/${name}`,
        mimeType: type,
      };
      const message = { id: "message-1", description: "" };
      // Another worker has already claimed audio transcription.
      const savedMessage =
        type === "audio/wav"
          ? {
              ...message,
              metadata: { audioTranscription: { status: "processing" } },
            }
          : message;
      mockSocialModuleMessageCreate.mockResolvedValueOnce(message);
      service.modules.social.message.updateMetadataIfCurrent = jest
        .fn()
        .mockResolvedValue(null);
      service.modules.social.message.findById = jest
        .fn()
        .mockResolvedValue(savedMessage);
      mockFileStorageFileCreate.mockResolvedValueOnce({ id: storedFile.id });
      service.modules.fileStorage = {
        file: { find: jest.fn().mockResolvedValue([storedFile]) },
      };
      const savedLinks: unknown[] = [];
      mockSocialModuleMessagesToFilesCreate.mockImplementation(
        async ({ data }) => {
          const link = { id: "media-link", ...data };
          savedLinks.push(link);
          return link;
        },
      );
      service.modules.social.messagesToFileStorageModuleFiles.find.mockResolvedValue(
        savedLinks,
      );
      const handler = new Handler(service);

      const response = await handler.execute(context, jest.fn());

      expect(mockFileStorageFileCreate.mock.calls).toHaveLength(1);
      const [{ data: upload }] = mockFileStorageFileCreate.mock.calls[0];
      expect(upload).toMatchObject({ adminTitle: name, file: { name, type } });
      expect(Buffer.from(await upload.file.arrayBuffer()).toString("hex")).toBe(
        hex,
      );
      expect(savedLinks).toEqual([
        {
          id: "media-link",
          messageId: message.id,
          fileStorageModuleFileId: storedFile.id,
          orderIndex: 0,
        },
      ]);
      expect(response).toEqual({
        data: {
          ...savedMessage,
          authorProfileIds: ["profile-1"],
          attachments: [storedFile],
        },
      });
    },
  );

  it("passes the selected text model and reasoning effort to the linked workflow", async () => {
    const service = createService();
    service.customerWork.messageFromThread.mockImplementationOnce(
      async (input: { metadata?: Record<string, unknown> }) => ({
        id: "workflow-message",
        variant: "customer-work",
        metadata: input.metadata,
      }),
    );
    const context = createContext([], {
      description: "Hello",
      metadata: { provider: { modelId: " gpt-5.2 ", reasoning: "high" } },
    });
    const response = await new Handler(service).execute(context, jest.fn());

    expect(response).toMatchObject({
      data: {
        id: "workflow-message",
        metadata: { provider: { modelId: "gpt-5.2", reasoning: "high" } },
        authorProfileIds: ["profile-1"],
        attachments: [],
      },
    });
    expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
  });

  it("submits employee training files and returns their private download references", async () => {
    const service = createService();
    const chat = { id: "chat-1", variant: "store-employee" };
    service.modules.social.chat.findById.mockResolvedValue(chat);
    const attachment = {
      id: "7e87970f-4675-4a18-a26d-f78ab3237794",
      name: "notes.txt",
    };
    service.customerWork.sendEmployeeTraining.mockResolvedValue({
      id: "training-message",
      variant: "customer-work",
      description: "",
      metadata: {
        customerWorkAttachments: [
          { ...attachment, digest: "a".repeat(64), mimeType: "text/plain" },
        ],
      },
    });
    const context = createContext([], { description: "", sourceSystemId: "1" });
    const form = await context.req.formData();
    form.append(
      "files",
      new File(["notes"], attachment.name, { type: "text/plain" }),
    );
    const request = new Request("http://localhost", {
      method: "POST",
      body: form,
    });
    context.req.formData = () => request.formData();
    context.json.mockImplementationOnce((payload: unknown) =>
      Response.json(payload),
    );

    const result = await new Handler(service).execute(context, jest.fn());

    expect(service.customerWork.sendEmployeeTraining.mock.calls).toHaveLength(
      1,
    );
    const [[submission]] = service.customerWork.sendEmployeeTraining.mock.calls;
    expect(submission).toEqual({
      actorId: "subject-1",
      actorProfileId: "profile-1",
      chat,
      threadId: "thread-1",
      text: "",
      sourceSystemId: "1",
      selection: undefined,
      attachments: [
        expect.objectContaining({ name: attachment.name, type: "text/plain" }),
      ],
    });
    expect(await submission.attachments[0].text()).toBe("notes");
    expect(await result.json()).toEqual({
      data: {
        id: "training-message",
        variant: "customer-work",
        description: "",
        metadata: {},
        privateAttachments: [{ ...attachment, mimeType: "text/plain" }],
        authorProfileIds: ["profile-1"],
        attachments: [],
      },
    });
    expect(mockFileStorageFileCreate).not.toHaveBeenCalled();
  });

  it("reserves CRM staff message authorship for the scoped workspace route", async () => {
    const service = createService();
    const events: string[] = [];
    const context = createContext(events, {
      description: "Fake staff reply",
      sourceSystemId: "workspace-staff:task:staff:operation",
    });
    await expect(
      new Handler(service).execute(context, jest.fn()),
    ).rejects.toThrow("This message key is reserved");
    expect(service.customerWork.messageFromThread).not.toHaveBeenCalled();
    expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
    expect(service.wakeMessage).not.toHaveBeenCalled();
    expect(
      service.messageDelivery.handleTelegramRequest,
    ).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it.each([
    { modelId: "gpt-5.2", reasoning: "unknown" },
    { modelId: "auto", reasoning: "high" },
  ])(
    "rejects an invalid reasoning selection before calling the workflow",
    async (provider) => {
      const service = createService();
      const context = createContext([], {
        description: "Hello",
        metadata: { provider },
      });
      await expect(
        new Handler(service).execute(context, jest.fn()),
      ).rejects.toThrow("Invalid provider model selection");
      expect(service.customerWork.messageFromThread).not.toHaveBeenCalled();
      expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
    },
  );

  it("rejects explicit workflow reasoning in an ordinary Social message", async () => {
    const context = createContext([], {
      description: "Hello",
      metadata: { provider: { modelId: "gpt-5.2", reasoning: "high" } },
    });
    await expect(
      new Handler(createService()).execute(context, jest.fn()),
    ).rejects.toThrow("Reasoning effort is unavailable for this conversation");
    expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
  });

  it.each([undefined, "hidden", "new-variant"])(
    "never falls back to public storage for chat variant %s",
    async (variant) => {
      const service = createService();
      service.modules.social.chat.findById.mockResolvedValue(
        variant && { variant },
      );
      service.repository = {
        withChatSettingsLock: (
          _id: string,
          operation: () => Promise<unknown>,
        ) => operation(),
      };
      service.module.subjectsToSocialModuleProfiles = { find: async () => [] };
      const events: string[] = [];
      const context = createContext(events);
      const form = await context.req.formData();
      form.append("files", new File(["private"], "private.txt"));
      await expect(
        new Handler(service).execute(context, jest.fn()),
      ).rejects.toThrow("chat is unavailable");
      expect(mockFileStorageFileCreate).not.toHaveBeenCalled();
      expect(mockSocialModuleMessageCreate).not.toHaveBeenCalled();
      expect(service.wakeMessage).not.toHaveBeenCalled();
      expect(
        service.messageDelivery.handleTelegramRequest,
      ).not.toHaveBeenCalled();
      expect(events).toEqual([]);
    },
  );

  it("stores each attachment separately and links all of them in message order", async () => {
    const service = createService();
    const context = createContext([]);
    const form = await context.req.formData();
    const files = [
      new File(["<p>Example</p>"], "demo.html", { type: "text/html" }),
      new File(["# Notes"], "notes.md", { type: "text/markdown" }),
    ];
    const storedFiles = files.map((file) => ({
      id: `stored-${file.name}`,
      file: `/uploads/${file.name}`,
      mimeType: file.type,
    }));
    for (const file of files) {
      form.append("files", file);
    }
    mockFileStorageFileCreate.mockImplementation(async ({ data }) =>
      storedFiles.find((file) => file.id === `stored-${data.file.name}`),
    );
    service.modules.fileStorage = {
      file: { find: jest.fn().mockResolvedValue([...storedFiles].reverse()) },
    };
    const savedLinks: unknown[] = [];
    mockSocialModuleMessagesToFilesCreate.mockImplementation(
      async ({ data }) => {
        const link = { id: `link-${data.fileStorageModuleFileId}`, ...data };
        savedLinks.unshift(link);
        return link;
      },
    );
    service.modules.social.messagesToFileStorageModuleFiles.find.mockResolvedValue(
      savedLinks,
    );
    const handler = new Handler(service);

    const response = await handler.execute(context, jest.fn());

    const uploads = mockFileStorageFileCreate.mock.calls.map(
      ([{ data }]) => data,
    );
    expect(uploads).toHaveLength(files.length);
    expect(savedLinks).toHaveLength(files.length);
    for (const [index, file] of files.entries()) {
      const upload = uploads.find((data) => data.adminTitle === file.name);
      expect(upload).toMatchObject({
        file: { name: file.name, type: file.type },
      });
      expect(Buffer.from(await upload.file.arrayBuffer())).toEqual(
        Buffer.from(await file.arrayBuffer()),
      );
      expect(savedLinks).toContainEqual({
        id: `link-${storedFiles[index].id}`,
        messageId: "message-1",
        fileStorageModuleFileId: storedFiles[index].id,
        orderIndex: index,
      });
    }
    expect(response).toEqual({
      data: {
        id: "message-1",
        description: "Hello",
        authorProfileIds: ["profile-1"],
        attachments: storedFiles,
      },
    });
  });

  /**
   * BDD Scenario
   * Given: a thread message create request succeeds.
   * When: the handler links the message to chat, thread, and author.
   * Then: the author relation is persisted before the HTTP response is returned.
   */
  it("When: message is created Then: profiles-to-messages is created before response", async () => {
    const savedAuthors: { messageId: string; profileId: string }[] = [];
    let authorsAtResponse: typeof savedAuthors = [];

    mockSocialModuleProfilesToMessagesCreate.mockImplementationOnce(
      async ({ data }) => {
        await new Promise<void>((resolve) => setImmediate(resolve));
        savedAuthors.push(data);
        return {};
      },
    );

    const handler = new Handler(createService());
    const context = createContext([]);
    context.json.mockImplementationOnce((payload: unknown) => {
      authorsAtResponse = [...savedAuthors];
      return Response.json(payload);
    });

    const response = await handler.execute(context, jest.fn());

    expect(authorsAtResponse).toEqual([
      { messageId: "message-1", profileId: "profile-1" },
    ]);
    expect(await response.json()).toEqual({
      data: {
        id: "message-1",
        description: "Hello",
        authorProfileIds: ["profile-1"],
        attachments: [],
      },
    });
  });

  /**
   * BDD Scenario
   * Given: a Telegram system message must precede a dependent AI reply.
   * When: message metadata requests awaited notification delivery.
   * Then: the create response is held until notification delivery completes.
   */
  it("When: system notification is awaited Then: delivery precedes response", async () => {
    const events: string[] = [];
    let finishNotification: (() => void) | undefined;
    let markNotificationStarted: (() => void) | undefined;
    const notificationStarted = new Promise<void>((resolve) => {
      markNotificationStarted = resolve;
    });

    mockSocialModuleMessageCreate.mockResolvedValueOnce({
      id: "message-1",
      description: "Tool calls",
      metadata: {
        systemMessage: {
          version: 1,
          source: "rbac.telegram.ai-execution",
          excludeFromOpenRouter: true,
          awaitNotification: true,
        },
      },
    });

    const handler = new Handler(createService());
    const receipt = jest
      .spyOn(TelegramMessageDelivery.prototype, "waitForReceipt")
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            markNotificationStarted?.();
            finishNotification = () => {
              events.push("notify");
              resolve();
            };
          }),
      );

    const executePromise = handler.execute(
      createContext(events, {
        description: "Tool calls",
        metadata: {
          systemMessage: {
            version: 1,
            source: "rbac.telegram.ai-execution",
            excludeFromOpenRouter: true,
            awaitNotification: true,
          },
        },
      }),
      jest.fn(),
    );

    await notificationStarted;
    expect(events).toEqual([]);

    finishNotification?.();
    await executePromise;

    expect(events).toEqual(["notify", "response"]);
    expect(receipt).toHaveBeenCalledWith(
      expect.objectContaining({ id: "message-1" }),
      "chat-1",
      "thread-1",
    );
    receipt.mockRestore();
  });

  /**
   * BDD Scenario
   * Given: the web composer persists its complete AI reaction intent with the message.
   * When: message creation normalizes that intent.
   * Then: the action logger remains enabled and receives one durable backend-dispatch trigger.
   */
  it("When: AI reaction intent is persisted Then: action dispatch is not suppressed", async () => {
    const events: string[] = [];
    const handler = new Handler(createService());
    const context = createContext(events, {
      description: "Use MCP",
      metadata: {
        rbacAiReactionRequest: {
          version: 1,
          modelId: " auto ",
          reasoning: "auto",
          skillIds: ["skill-1", "skill-1"],
          useKnowledgeSearch: false,
        },
      },
    });

    await handler.execute(context, jest.fn());

    expect(mockSocialModuleMessageCreate).toHaveBeenCalledWith({
      data: {
        description: "Use MCP",
        metadata: {
          rbacAiReactionRequest: {
            version: 1,
            modelId: "auto",
            reasoning: "auto",
            skillIds: ["skill-1"],
            useKnowledgeSearch: false,
          },
        },
      },
    });
    expect(context.header).not.toHaveBeenCalledWith(
      "X-SPS-SKIP-ACTION-LOGGER",
      "1",
    );
    expect(events).toEqual(["response"]);
  });

  it("preserves the message and requested chat options in a former document thread", async () => {
    const service = createService();
    service.modules.social.thread.findById.mockResolvedValue({
      id: "thread-1",
      metadata: {
        aiChatDocument: {
          key: "brief",
          profileId: "assistant-profile",
          sourceIds: ["brief-source"],
        },
      },
    });
    const handler = new Handler(service);
    const data = {
      description: "Prepare the brief",
      metadata: {
        rbacAiReactionRequest: {
          version: 1,
          modelId: "auto",
          reasoning: "auto",
          skillIds: ["user-skill"],
          useKnowledgeSearch: false,
        },
      },
    };

    await handler.execute(createContext([], data), jest.fn());

    expect(mockSocialModuleMessageCreate).toHaveBeenCalledWith({ data });
    expect(mockSocialModuleThreadsToMessagesCreate).toHaveBeenCalledWith({
      data: { messageId: "message-1", threadId: "thread-1" },
    });
  });
});
