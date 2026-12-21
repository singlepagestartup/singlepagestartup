/**
 * BDD Suite: Group chat attachment authorization.
 * Given: a private file attached to a message in an ordinary chat.
 * When: a member or outsider reads or edits the message.
 * Then: members and root administrators can read ordinary chat files.
 * Only a participating author can attach more files.
 */
import type { IModel as Message } from "@sps/social/models/message/sdk/model";
import { PLACED_ORDER_SUPPORT_CHAT_VARIANT } from "@sps/social/models/chat/sdk/model";
import type { IModel as MessageFile } from "@sps/social/relations/messages-to-file-storage-module-files/sdk/model";
import { Service } from "./attachments";

const scope = {
  subjectId: "member",
  profileId: "profile",
  chatId: "chat",
  threadId: "thread",
};
const message = { id: "message", variant: "default" } as Message;
const relation = {
  messageId: message.id,
  fileStorageModuleFileId: "file",
  variant: "chat-attachment",
  orderIndex: 4,
} as MessageFile;

function fixture() {
  const membership = jest
    .fn()
    .mockResolvedValue([{ variant: "default", profileId: "profile" }]);
  const placement = jest
    .fn()
    .mockResolvedValue([{ chatId: "chat", variant: "default" }]);
  const files = jest.fn().mockResolvedValue([relation]);
  const createFile = jest.fn().mockResolvedValue({
    id: "stored-file",
    name: "notes.txt",
    mimeType: "application/octet-stream",
    digest: "unreturned-digest",
  });
  const linkFile = jest.fn().mockResolvedValue({ id: "file-placement" });
  const owners = jest
    .fn()
    .mockResolvedValue([
      { variant: "default", socialModuleProfileId: "profile" },
    ]);
  const createMessage = jest.fn().mockResolvedValue(message);
  const updateMessage = jest.fn().mockResolvedValue(message);
  const authors = jest.fn().mockResolvedValue([{ profileId: "profile" }]);
  const inChat = jest.fn((_: string, operation: () => Promise<unknown>) =>
    operation(),
  );
  const chatHistory = jest.fn().mockResolvedValue({});
  const isAdmin = jest.fn().mockResolvedValue(false);
  const hasRootPermission = jest.fn().mockResolvedValue(false);
  const chatAccess = jest
    .fn()
    .mockResolvedValue(new Map([["chat", "ordinary"]]));
  const findChat = jest
    .fn()
    .mockResolvedValue({ id: "chat", variant: "default" });
  const subject = {
    socialModuleChatLifecycleIsSubjectAdmin: isAdmin,
    isAuthorizedService: { hasRootPermission },
    protectedContent: { grants: jest.fn().mockResolvedValue({ links: [] }) },
    customerWork: { chatAccess },
    placedOrderSupport: { canRead: jest.fn().mockResolvedValue(false) },
    module: { subjectsToSocialModuleProfiles: { find: owners } },
    modules: {
      social: {
        profilesToChats: { find: membership },
        profile: {
          find: jest
            .fn()
            .mockResolvedValue([{ id: "profile", variant: "default" }]),
        },
        chat: { findById: findChat },
        thread: {
          findById: jest.fn().mockResolvedValue({ variant: "default" }),
        },
        chatsToCrmModuleTasks: { forThread: jest.fn() },
        chatsToMessages: {
          find: jest.fn().mockResolvedValue([
            {
              chatId: "chat",
              messageId: message.id,
              variant: "default",
              createdAt: new Date(100),
            },
          ]),
          create: jest.fn(),
        },
        chatsToThreads: { find: placement },
        threadsToMessages: {
          find: jest
            .fn()
            .mockResolvedValue([
              { threadId: "thread", messageId: message.id, variant: "default" },
            ]),
          create: jest.fn(),
        },
        profilesToMessages: { find: authors, create: jest.fn() },
        messagesToFileStorageModuleFiles: { find: files, create: linkFile },
        message: {
          findById: jest.fn().mockResolvedValue(message),
          create: createMessage,
          update: updateMessage,
        },
      },
      fileStorage: {
        file: {
          createPrivateFile: createFile,
          privateContent: {
            metadataByIds: jest.fn().mockResolvedValue([
              {
                id: "file",
                variant: "chat-attachment",
                mimeType: "image/jpeg",
                adminTitle: "photo.jpg",
                privateDigest: "unreturned-digest",
                file: "private:unreturned-path",
              },
            ]),
          },
        },
      },
    },
    repository: {
      withChatSettingsLock: inChat,
      chatPlacementTime: async () => new Date(),
      chatHistory,
      readableChatMessageIds: jest.fn(
        async (_scope, ids, after) =>
          new Set<string>(!after || after < new Date(100) ? ids : []),
      ),
    },
  };
  const service = new Service(
    subject as unknown as ConstructorParameters<typeof Service>[0],
  );
  return {
    service,
    isAdmin,
    hasRootPermission,
    chatAccess,
    findChat,
    chatHistory,
    membership,
    owners,
    placement,
    files,
    createFile,
    linkFile,
    createMessage,
    updateMessage,
    authors,
    inChat,
  };
}

it("checks the caller's current membership on every byte authorization", async () => {
  const { service, membership, owners } = fixture();
  await expect(service.canRead("member", "file")).resolves.toBe(true);
  expect(owners).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "subjectId", method: "eq", value: "member" }],
      },
    },
  });
  membership.mockResolvedValue([{ variant: "hidden", profileId: "profile" }]);
  await expect(service.canRead("member", "file")).resolves.toBe(false);
  membership.mockResolvedValue([]);
  await expect(service.canRead("member", "file")).resolves.toBe(false);
});

it("rechecks the root grant for observation and leaves uploads and edits to members", async () => {
  const {
    service,
    membership,
    isAdmin,
    hasRootPermission,
    createMessage,
    updateMessage,
    createFile,
    files,
  } = fixture();
  membership.mockResolvedValue([]);
  isAdmin.mockResolvedValue(true);
  hasRootPermission.mockResolvedValue(true);
  const read = () => service.canRead(scope.subjectId, "file");
  const describe = () => service.describe(scope, [message], [relation]);
  await expect(read()).resolves.toBe(true);
  expect((await describe()).get(message.id)).toHaveLength(1);
  const input = {
    ...scope,
    data: { description: "Observer post" },
    files: [new File(["notes"], "notes.txt")],
  };
  await expect(service.create(input)).rejects.toThrow("unavailable");
  await expect(
    service.update({ ...input, messageId: message.id }),
  ).rejects.toThrow("unavailable");
  expect(createMessage).not.toHaveBeenCalled();
  expect(updateMessage).not.toHaveBeenCalled();
  expect(createFile).not.toHaveBeenCalled();
  hasRootPermission.mockResolvedValue(false);
  await expect(read()).resolves.toBe(false);
  await expect(describe()).resolves.toEqual(new Map());
  hasRootPermission.mockResolvedValue(true);
  isAdmin.mockResolvedValue(false);
  await expect(read()).resolves.toBe(true);
  isAdmin.mockResolvedValue(true);
  files.mockResolvedValue([]);
  await expect(read()).resolves.toBe(false);
  await expect(describe()).resolves.toEqual(new Map());
});

it("keeps hidden, task and support conversations outside administrative observation", async () => {
  const {
    service,
    membership,
    isAdmin,
    hasRootPermission,
    findChat,
    chatAccess,
  } = fixture();
  membership.mockResolvedValue([]);
  isAdmin.mockResolvedValue(true);
  hasRootPermission.mockResolvedValue(true);
  for (const variant of [
    "hidden",
    "customer-work",
    PLACED_ORDER_SUPPORT_CHAT_VARIANT,
    "ai-chat",
  ]) {
    findChat.mockResolvedValue({ id: scope.chatId, variant });
    await expect(service.canRead(scope.subjectId, "file")).resolves.toBe(false);
    await expect(
      service.describe(scope, [message], [relation]),
    ).resolves.toEqual(new Map());
  }
  findChat.mockResolvedValue({ id: scope.chatId, variant: "default" });
  chatAccess.mockResolvedValue(new Map([[scope.chatId, "staff"]]));
  await expect(service.canRead(scope.subjectId, "file")).resolves.toBe(false);
  await expect(service.describe(scope, [message], [relation])).resolves.toEqual(
    new Map(),
  );
});

it("ties metadata and bytes to the message placement even for a file added later", async () => {
  const { service, membership, chatHistory } = fixture();
  membership.mockResolvedValue([{ profileId: "profile", variant: "invited" }]);
  chatHistory.mockResolvedValue({ after: new Date(500) });
  await expect(service.canRead("member", "file")).resolves.toBe(false);
  await expect(service.describe(scope, [message], [relation])).resolves.toEqual(
    new Map(),
  );
  chatHistory.mockResolvedValue({});
  await expect(service.canRead("member", "file")).resolves.toBe(true);
  expect(
    (await service.describe(scope, [message], [relation])).get(message.id),
  ).toHaveLength(1);
});

it("denies files or threads with a second placement", async () => {
  const { service, files, placement, owners } = fixture();
  files.mockResolvedValueOnce([relation, { ...relation, messageId: "other" }]);
  await expect(service.canRead("member", "file")).resolves.toBe(false);
  placement.mockResolvedValueOnce([
    { chatId: "chat", variant: "default" },
    { chatId: "other-chat", variant: "default" },
  ]);
  await expect(service.canRead("member", "file")).resolves.toBe(false);
  expect(owners).not.toHaveBeenCalled();
});

it("omits a filename linked to more than one message, including a different chat", async () => {
  const { service, files } = fixture();
  files.mockResolvedValueOnce([relation, { ...relation, messageId: "other" }]);
  const result = await service.describe(scope, [message], [relation]);
  expect(result.size).toBe(0);
});

it("projects only the descriptor for the requested chat and thread", async () => {
  const { service } = fixture();
  const current = await service.describe(scope, [message], [relation]);
  expect(current.get(message.id)).toEqual([
    { id: "file", name: "photo.jpg", mimeType: "image/jpeg", source: "chat" },
  ]);
  const wrongThread = await service.describe(
    { ...scope, threadId: "other" },
    [message],
    [relation],
  );
  expect(wrongThread.size).toBe(0);
});

it("links only a newly written multipart file and keeps the response free of storage metadata", async () => {
  const { service, createMessage, createFile, linkFile, inChat } = fixture();
  const file = new File(["notes"], "notes.txt", { type: "image/jpeg" });
  const created = await service.create({
    ...scope,
    data: { id: "caller-message" },
    files: [file],
  });
  expect(inChat).toHaveBeenCalledWith("chat", expect.any(Function));
  expect(createMessage).toHaveBeenCalledWith({ data: {} });
  expect(createFile).toHaveBeenCalledWith(file, "chat-attachment");
  expect(linkFile).toHaveBeenCalledWith({
    data: {
      messageId: "message",
      fileStorageModuleFileId: "stored-file",
      orderIndex: 0,
      variant: "chat-attachment",
    },
  });
  expect(created.privateAttachments).toEqual([
    {
      id: "stored-file",
      name: "notes.txt",
      mimeType: "application/octet-stream",
      source: "chat",
    },
  ]);
});

it("allows only the current author to append a private attachment after existing files", async () => {
  const { service, updateMessage, authors, linkFile } = fixture();
  const input = {
    ...scope,
    messageId: message.id,
    data: { description: "Updated" },
    files: [new File(["notes"], "notes.txt")],
  };
  authors.mockResolvedValueOnce([]);
  await expect(service.update(input)).rejects.toThrow(
    "The message is unavailable",
  );
  expect(updateMessage).not.toHaveBeenCalled();
  await expect(service.update(input)).resolves.toEqual(message);
  expect(linkFile).toHaveBeenCalledWith({
    data: {
      messageId: "message",
      fileStorageModuleFileId: "stored-file",
      orderIndex: 5,
      variant: "chat-attachment",
    },
  });
});
