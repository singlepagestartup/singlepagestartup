const readFiles = jest.fn();
const readBytes = jest.fn(async () => Buffer.from("Fixture text"));
import { Service } from "./index";

beforeEach(() => readFiles.mockReset());
it("returns authors and all ordered attachments only for the authorized messages", async () => {
  const authors = {
    find: jest.fn().mockResolvedValue([
      { messageId: "message", profileId: "reader", variant: "read" },
      { messageId: "message", profileId: "owner", variant: "default" },
    ]),
  };
  const links = {
    find: jest.fn().mockResolvedValue([
      {
        messageId: "message",
        fileStorageModuleFileId: "second",
        orderIndex: 1,
      },
      { messageId: "message", fileStorageModuleFileId: "first", orderIndex: 0 },
    ]),
  };
  readFiles.mockResolvedValue([{ id: "first" }, { id: "second" }]);
  const result = await new Service({
    modules: {
      social: {
        profile: {
          profilePresentation: jest.fn(async ({ id }) => ({
            id,
            title: { en: "Former member" },
            subtitle: {},
            avatar: null,
          })),
        },
        profilesToMessages: authors,
        messagesToFileStorageModuleFiles: links,
      },
      fileStorage: { file: { find: readFiles, readBytes } },
    },
  } as any).enrich([{ id: "message", description: "hello" }] as any);
  expect(result[0].readerProfileIds).toEqual(["reader"]);
  expect(result[0].authorProfileIds).toEqual(["owner"]);
  expect(result[0].authorProfiles).toEqual([
    { id: "owner", title: { en: "Former member" }, subtitle: {}, avatar: null },
  ]);
  expect(result[0].attachments?.map((f) => f.id)).toEqual(["first", "second"]);
  expect(authors.find).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "messageId", method: "inArray", value: ["message"] }],
      },
    },
  });
  expect(readFiles).toHaveBeenCalledWith(
    expect.objectContaining({
      params: {
        filters: {
          and: [
            { column: "id", method: "inArray", value: ["second", "first"] },
          ],
        },
      },
    }),
  );
});

it("projects the first read time and public profile only to a verified author in the thread", async () => {
  const createdAt = new Date("2026-04-04T12:31:40Z");
  const links = [
    { messageId: "message", profileId: "sender", variant: "default" },
    { messageId: "message", profileId: "sender", variant: "read", createdAt },
    { messageId: "message", profileId: "reader", variant: "read", createdAt },
    {
      messageId: "elsewhere",
      profileId: "stranger",
      variant: "read",
      createdAt,
    },
  ];
  const presentation = jest.fn(async ({ id }) => ({
    id,
    title: { ru: id },
    subtitle: {},
    avatar: null,
  }));
  const authoredThreadMessages = jest
    .fn()
    .mockResolvedValueOnce(new Set(["message"]))
    .mockResolvedValueOnce(new Set());
  const service = new Service({
    chatActivityRead: { authoredThreadMessages },
    modules: {
      social: {
        profilesToMessages: { find: async () => links },
        messagesToFileStorageModuleFiles: { find: async () => [] },
        profile: { profilePresentation: presentation },
      },
    },
  } as any);
  const scope = {
    subjectId: "subject",
    profileId: "sender",
    chatId: "chat",
    threadId: "thread",
  };
  const [own] = await service.enrich([{ id: "message" }] as any, scope);
  expect(own.readReceipts).toEqual([
    {
      profile: {
        id: "reader",
        title: { ru: "reader" },
        subtitle: {},
        avatar: null,
      },
      readAt: createdAt,
    },
  ]);
  expect(authoredThreadMessages).toHaveBeenCalledWith({
    ...scope,
    messageIds: ["message"],
  });
  presentation.mockClear();
  const [other] = await service.enrich([{ id: "message" }] as any, {
    ...scope,
    profileId: "reader",
  });
  expect(other.readReceipts).toBeUndefined();
  expect(presentation.mock.calls.map(([{ id }]) => id)).toEqual(["sender"]);
});

it("does not enumerate authors or files for an empty chat", async () => {
  const result = await new Service({ modules: { social: {} } } as any).enrich(
    [],
  );
  expect(result).toEqual([]);
  expect(readFiles).not.toHaveBeenCalled();
});

it("blocks a legacy renamed SVG read projection and preserves its File record and gallery order", async () => {
  const stored = {
    id: "legacy",
    file: "/renamed.png",
    mimeType: "image/png",
    extension: "png",
  };
  const readBytes = jest.fn(async () =>
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
  );
  const result = await new Service({
    modules: {
      social: {
        profilesToMessages: { find: async () => [] },
        messagesToFileStorageModuleFiles: {
          find: async () => [
            {
              messageId: "message",
              fileStorageModuleFileId: "legacy",
              orderIndex: 0,
            },
          ],
        },
      },
      fileStorage: { file: { find: async () => [stored], readBytes } },
    },
  } as any).enrich([{ id: "message" }] as any);
  expect(result[0].attachments).toEqual([
    expect.objectContaining({ id: "legacy", mimeType: "image/svg+xml" }),
  ]);
  expect(stored.mimeType).toBe("image/png");
});

it("indexes public file names and legacy protected records without reading media bytes or author profiles", async () => {
  const privateId = "ef00e598-d16c-424a-8f6b-b18a5156b76d";
  const findLinks = jest
    .fn()
    .mockResolvedValue([
      { messageId: "public", fileStorageModuleFileId: "file" },
    ]);
  const readBytes = jest.fn();
  const service = new Service({
    modules: {
      social: { messagesToFileStorageModuleFiles: { find: findLinks } },
      fileStorage: {
        file: {
          find: async () => [
            { id: "file", file: "/public/notes.txt", adminTitle: "Notes" },
          ],
          readBytes,
        },
      },
    },
  } as any);
  const result = await service.attachmentIndex([
    { id: "empty", variant: "default" },
    {
      id: "private",
      variant: "customer-work",
      metadata: {
        customerWorkMedia: {
          id: privateId,
          digest: "a".repeat(64),
          mimeType: "audio/wav",
        },
      },
    },
    { id: "public", variant: "default" },
  ] as any);
  expect(result.map((message) => message.id)).toEqual(["private", "public"]);
  expect(result[0].privateAttachments).toEqual([
    { id: privateId, name: "clip.wav", mimeType: "audio/wav" },
  ]);
  expect(result[0]).not.toHaveProperty("metadata");
  expect(result[0]).not.toHaveProperty("description");
  expect(result[1].publicAttachmentRefs).toEqual([
    { id: "file", name: "Notes" },
  ]);
  expect(findLinks.mock.calls[0][0].params.filters.and[0].value).toEqual([
    "empty",
    "public",
  ]);
  expect(readBytes).not.toHaveBeenCalled();
});

describe("changing a message in an ordinary chat", () => {
  const request = {
    subjectId: "member",
    chatId: "room",
    profileId: "writer",
    messageId: "message",
  };
  function conversation() {
    const members = [
      { chatId: "room", profileId: "writer", variant: "default" },
      { chatId: "room", profileId: "reader", variant: "default" },
    ];
    const messages = [
      { chatId: "room", messageId: "message", variant: "default" },
    ];
    const authors = [
      { messageId: "message", profileId: "writer", variant: "default" },
      { messageId: "message", profileId: "reader", variant: "read" },
    ];
    const relation = (rows: Record<string, string>[]) => ({
      find: async ({
        params,
      }: {
        params: { filters: { and: { column: string; value: string }[] } };
      }) =>
        rows.filter((r) =>
          params.filters.and.every(({ column, value }) => r[column] === value),
        ),
    });
    const message = {
      id: "message",
      variant: "default",
      description: "Sent by writer",
    };
    const service = new Service({
      modules: {
        social: {
          profilesToChats: relation(members),
          profilesToMessages: relation(authors),
          chatsToMessages: relation(messages),
          chat: { findById: async () => ({ id: "room", variant: "default" }) },
          message: { findById: async () => message },
        },
      },
      customerWork: { chatAccess: async () => new Map([["room", "ordinary"]]) },
      chatHistoryRead: { chatHistory: async () => ({}) },
      permissionVisibility: {
        readableChatMessageIds: async () => new Set(["message"]),
      },
    } as unknown as ConstructorParameters<typeof Service>[0]);
    return { service, members, messages, message };
  }
  it("allows the current author and refuses a reader who has seen the same message", async () => {
    const { service, message } = conversation();
    await expect(service.editable(request)).resolves.toEqual(message);
    await expect(
      service.editable({ ...request, profileId: "reader" }),
    ).rejects.toThrow("unavailable");
    expect(message.description).toBe("Sent by writer");
  });
  it("revokes the writer's access on leaving and rejects a message shared across chats", async () => {
    const { service, members, messages } = conversation();
    members[0].variant = "hidden";
    await expect(service.editable(request)).rejects.toThrow("unavailable");
    members[0].variant = "default";
    messages.push({ ...messages[0], chatId: "another" });
    await expect(service.editable(request)).rejects.toThrow("unavailable");
  });
  it("preserves the service conversation even for its author", async () => {
    const { service, message } = conversation();
    message.variant = "customer-work";
    await expect(service.editable(request)).rejects.toThrow(
      "cannot be changed",
    );
  });
});
