import { TelegramMessageDelivery } from "./message-delivery";

function fixture() {
  const subject = {
    modules: {
      social: {
        chat: {
          findById: jest.fn().mockResolvedValue({
            variant: "telegram",
            sourceSystemId: "-9876",
          }),
        },
        thread: {
          findById: jest
            .fn()
            .mockResolvedValue({ variant: "telegram", sourceSystemId: "42" }),
        },
        chatsToThreads: {
          find: jest
            .fn()
            .mockResolvedValue([{ chatId: "group", variant: "telegram" }]),
        },
        messagesToFileStorageModuleFiles: {
          find: jest.fn().mockResolvedValue([]),
        },
        chatsToCrmModuleTasks: { forThread: jest.fn() },
      },
      fileStorage: { file: { publicMetadata: jest.fn() } },
      notification: {
        topic: { queueConversationReply: jest.fn().mockResolvedValue(true) },
        notification: { findById: jest.fn() },
      },
    },
    wakeMessage: jest.fn(),
  };
  const state = {
    message: {
      id: "social",
      variant: "default",
      description: "Message",
      sourceSystemId: "web-retry-key",
      metadata: {},
    },
    chatId: "group",
    threadId: "thread",
    support: false,
    task: undefined,
  };
  const service = new TelegramMessageDelivery(subject as never);
  const deliver = (input: unknown = state) =>
    service.deliver("social", input as never);
  return { subject, state, service, deliver, ...subject.modules };
}

it("addresses a native group topic by the Social message ID and only includes its public attachments", async () => {
  const f = fixture();
  const ids = ["late", "private", "early", "external", "traversal"];
  f.social.messagesToFileStorageModuleFiles.find.mockResolvedValue(
    ids.map((id, i) => ({
      fileStorageModuleFileId: id,
      orderIndex: ids.length - i,
    })),
  );
  f.fileStorage.file.publicMetadata.mockResolvedValue([
    { id: "late", file: "/files/last.png" },
    { id: "early", file: "/files/first.png" },
    { id: "private", file: "private:test" },
    { id: "external", file: "//other.test/x" },
    { id: "traversal", file: "/../private/x" },
  ]);
  await f.deliver({
    ...f.state,
    profiles: new Map([
      ["member1", ["p1"]],
      ["member2", ["p2"]],
    ]),
  });
  expect(f.notification.topic.queueConversationReply).toHaveBeenCalledTimes(1);
  expect(f.notification.topic.queueConversationReply).toHaveBeenCalledWith(
    expect.objectContaining({
      messageId: "social",
      destination: { provider: "telegram", account: "-9876" },
      thread: { sourceSystemId: "42" },
      fileIds: [],
      publicFiles: [
        expect.stringMatching(/\/public\/files\/first\.png$/),
        expect.stringMatching(/\/public\/files\/last\.png$/),
      ],
    }),
  );
});

it("allows only the native root or an explicitly bound topic, including a web-created topic", async () => {
  const f = fixture();
  f.social.thread.findById.mockResolvedValue({
    variant: "default",
    sourceSystemId: null,
  });
  f.social.chatsToThreads.find.mockResolvedValue([
    { variant: "default", chatId: "group" },
  ]);
  await f.deliver();
  expect(f.notification.topic.queueConversationReply).toHaveBeenLastCalledWith(
    expect.objectContaining({ thread: undefined }),
  );
  f.social.thread.findById.mockResolvedValue({
    variant: "custom",
    sourceSystemId: "72",
  });
  f.social.chatsToThreads.find.mockResolvedValue([
    { variant: "telegram", chatId: "group" },
  ]);
  await f.deliver();
  expect(f.notification.topic.queueConversationReply).toHaveBeenLastCalledWith(
    expect.objectContaining({ thread: { sourceSystemId: "72" } }),
  );
});

it.each([
  ["ordinary web chat", "web", "default", null, ["group:default"]],
  ["unbound private discussion", "telegram", "custom", null, ["group:custom"]],
  [
    "forged source on a private discussion",
    "telegram",
    "custom",
    "42",
    ["group:custom"],
  ],
  [
    "private support in native group",
    "telegram",
    "order-support",
    "42",
    ["group:telegram"],
  ],
  ["closed native topic", "telegram", "closed", "42", ["group:telegram"]],
  ["missing topic number", "telegram", "telegram", null, ["group:telegram"]],
  [
    "ambiguous placement",
    "telegram",
    "telegram",
    "42",
    ["group:telegram", "other:telegram"],
  ],
  [
    "topic belonging to another chat",
    "telegram",
    "telegram",
    "42",
    ["other:telegram"],
  ],
] as const)("skips %s", async (_name, chat, thread, topic, links) => {
  const f = fixture();
  f.social.chat.findById.mockResolvedValue({
    variant: chat,
    sourceSystemId: "-9876",
  });
  f.social.thread.findById.mockResolvedValue({
    variant: thread,
    sourceSystemId: topic,
  });
  f.social.chatsToThreads.find.mockResolvedValue(
    links.map((value) => {
      const [chatId, variant] = value.split(":");
      return { chatId, variant };
    }),
  );
  await f.deliver();
  expect(f.notification.topic.queueConversationReply).not.toHaveBeenCalled();
});

it("skips Telegram updates, albums, interim audio, orders and support managed by customer work", async () => {
  const f = fixture();
  for (const change of [
    { sourceSystemId: "197" },
    { metadata: { telegram: { sourceMessageIds: [2, 3] } } },
    { variant: "customer-work" },
    { workReplyKey: "reply" },
    { metadata: { audioTranscription: { status: "processing" } } },
    { metadata: { audioTranscription: { status: "failed" } } },
  ]) {
    await f.deliver({ ...f.state, message: { ...f.state.message, ...change } });
  }
  await f.deliver({ ...f.state, support: true });
  await f.deliver({ ...f.state, task: { id: "order" } });
  f.social.messagesToFileStorageModuleFiles.find.mockResolvedValue([
    { fileStorageModuleFileId: "raw", orderIndex: 0 },
  ]);
  f.fileStorage.file.publicMetadata.mockResolvedValue([
    { file: "/files/note.ogg", id: "raw", mimeType: "audio/ogg" },
  ]);
  await f.deliver();
  expect(f.notification.topic.queueConversationReply).not.toHaveBeenCalled();
});

it("wakes the existing job and observes only the native receipt for the original message", async () => {
  const f = fixture();
  f.notification.notification.findById.mockResolvedValue({
    status: "sent",
    reciever: "-9876",
  });
  await f.service.waitForReceipt(f.state.message as never, "group", "thread");
  expect(f.subject.wakeMessage).toHaveBeenCalledWith("social");
  expect(f.notification.notification.findById).toHaveBeenCalledWith({
    id: "social",
  });
  expect(f.notification.topic.queueConversationReply).not.toHaveBeenCalled();
});
