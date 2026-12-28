import { Service } from "./index";
import { Service as ChatSettings } from "../../crm/task/chat-settings";

const chats = [
  { id: "ordinary", variant: "default" },
  { id: "multi-thread", variant: "default" },
  { id: "own-order", variant: "customer-work" },
  { id: "other-order", variant: "default" },
  { id: "orphan", variant: "customer-work" },
  { id: "ambiguous", variant: "customer-work" },
];

const trainingChat = {
  id: "training",
  variant: "store-employee",
  sourceSystemId: "store:viewer:employee",
  slug: "training-slug",
};
function fixture() {
  const links = [
    { chatId: "own-order", threadId: "first", crmModuleTaskId: "mine" },
    { chatId: "other-order", threadId: "second", crmModuleTaskId: "theirs" },
    { chatId: "ambiguous", threadId: "third", crmModuleTaskId: "also-mine" },
    { chatId: "ambiguous", threadId: "fourth", crmModuleTaskId: "theirs" },
    {
      chatId: "multi-thread",
      threadId: "fifth",
      crmModuleTaskId: "consultation",
    },
  ];
  const social = {
    chatsToThreads: { find: jest.fn().mockResolvedValue([]) },
    chat: {
      findById: jest.fn(async ({ id }) =>
        [...chats, trainingChat].find((chat) => chat.id === id),
      ),
    },
    chatsToCrmModuleTasks: {
      find: jest.fn(async ({ params }) => {
        const filter = params.filters.and[0];
        expect(filter.column).toBe("chatId");
        return links.filter(({ chatId }) =>
          Array.isArray(filter.value)
            ? filter.value.includes(chatId)
            : filter.value === chatId,
        );
      }),
      forThread: jest.fn(async (threadId: string) =>
        links.find((link) => link.threadId === threadId),
      ),
    },
  };
  const task = {
    id: "theirs",
    storeId: "store",
    customerId: "someone",
    openingKey: "customer-task",
  };
  const find = jest.fn(async () => [
    task,
    { id: "mine", customerId: "viewer" },
    { id: "also-mine", customerId: "viewer" },
    { id: "consultation", customerId: "viewer" },
  ]);
  const scopeForChat = async (subjectId: string) => {
    if (subjectId !== "viewer") {
      throw new Error("Not Found error. Employee training chat is unavailable");
    }
    return { profileId: "employee-profile" };
  };
  const owners = new Set<string>();
  const chatOwnership = {
    ownerMembership: async (id: string, chatId: string) =>
      owners.has(id + ":" + chatId) ? { variant: "owner" } : undefined,
    isOwner: async (id: string, chatId: string) =>
      owners.has(id + ":" + chatId),
    assertOwner: async (id: string, chatId: string) => {
      if (!owners.has(id + ":" + chatId)) {
        throw new Error("Forbidden error. Chat owner required");
      }
    },
  };
  const storeOwners = new Set<string>();
  const hasGrant = jest.fn().mockResolvedValue(true);
  const workspace = {
    employees: {
      scopeForChat,
      ownerMembership: async (id: string, storeId: string) =>
        storeId === "store" && storeOwners.has(id)
          ? { variant: "owner" }
          : undefined,
    },
    isStoreOwner: async (id: string, storeId: string) =>
      storeId === "store" && storeOwners.has(id),
    canParticipateInChat: async () => false,
  };
  const subject = {
    chatOwnership,
    protectedContent: { hasGrant },
    permissionVisibility: {
      readableChatIds: jest.fn(async (_subjectId, ids) => new Set(ids)),
    },
    modules: {
      social,
      crm: {
        task: {
          find,
          findById: async ({ id }: { id: string }) =>
            id === task.id ? task : undefined,
          getFunnel: async () => ({ kind: "consultation" }),
        },
      },
    },
    storeEmployees: workspace.employees,
    storeAccess: { isStoreOwner: workspace.isStoreOwner },
    taskChat: { canParticipateInChat: workspace.canParticipateInChat },
    customerWork: {
      workspaceChannel: async () => ({
        chatId: "other-order",
        threadId: "second",
      }),
    },
  } as unknown as ConstructorParameters<typeof Service>[0];
  Object.assign(subject, { taskChatSettings: new ChatSettings(subject) });
  const service = new Service(subject);
  return { service, find, owners, storeOwners, hasGrant };
}
it("recognizes the customer's order and ordinary chats while excluding foreign, incomplete and ambiguous orders", async () => {
  const { service } = fixture();
  expect(await service.chatAccess("viewer", chats)).toEqual(
    new Map([
      ["ordinary", "ordinary"],
      ["multi-thread", "customer"],
      ["own-order", "customer"],
    ]),
  );
});

it("lists a training chat for its actor and only allows edits to the exact employee's sidebar", async () => {
  const { service } = fixture();
  expect(
    (await service.chatAccess("viewer", [trainingChat])).get(trainingChat.id),
  ).toBe("employee-training");
  expect(
    (await service.chatAccess("customer", [trainingChat])).has(trainingChat.id),
  ).toBe(false);
  const access = { subjectId: "viewer", chatId: trainingChat.id, edit: true };
  await expect(service.assertChatAccess(access)).rejects.toThrow("Forbidden");
  await expect(
    service.assertChatAccess({
      ...access,
      targetProfileId: "employee-profile",
    }),
  ).resolves.toBeUndefined();
  await expect(
    service.assertChatAccess({ ...access, targetProfileId: "another-profile" }),
  ).rejects.toThrow("Forbidden");
});

it("keeps ordinary sibling threads editable when a conversation enters CRM", async () => {
  const { service } = fixture();
  const scope = { subjectId: "viewer", chatId: "multi-thread", edit: true };
  await expect(
    service.assertChatAccess({ ...scope, threadId: "fifth" }),
  ).rejects.toThrow("Forbidden");
  await expect(
    service.assertChatAccess({ ...scope, threadId: "sixth" }),
  ).resolves.toBeUndefined();
});
it("applies the same ownership rule on a direct read and keeps customer edits on their dedicated route", async () => {
  const { service } = fixture();
  const scope = { subjectId: "viewer", edit: false };
  await expect(
    service.assertChatAccess({ ...scope, chatId: "other-order" }),
  ).rejects.toThrow("Not Found");
  await expect(
    service.assertChatAccess({ ...scope, chatId: "own-order" }),
  ).resolves.toBeUndefined();
  await expect(
    service.assertChatAccess({ ...scope, chatId: "own-order", edit: true }),
  ).rejects.toThrow("Forbidden");
});

it("requires the actor's explicit owner link for ordinary chat, roster and thread settings", async () => {
  const { service, owners } = fixture();
  owners.add("creator:ordinary");
  owners.add("member:another-chat");
  for (const operation of [
    "update-chat",
    "delete-chat",
    "members",
    "create-thread",
    "update-thread",
    "delete-thread",
  ] as const) {
    const props = {
      chatId: "ordinary",
      edit: true,
      settingsOperation: operation,
    };
    await expect(
      service.assertChatAccess({ ...props, subjectId: "member" }),
    ).rejects.toThrow("owner");
    await expect(
      service.assertChatAccess({ ...props, subjectId: "creator" }),
    ).resolves.toBeUndefined();
  }
  await expect(
    service.assertChatAccess({
      subjectId: "member",
      chatId: "ordinary",
      edit: false,
    }),
  ).resolves.toBeUndefined();
});

it("requires a recorded owner even for staff already admitted to employee training", async () => {
  const { service, owners } = fixture();
  const props = {
    subjectId: "viewer",
    chatId: trainingChat.id,
    edit: true,
    settingsOperation: "update-chat",
  } as const;
  await expect(service.assertChatAccess(props)).rejects.toThrow("owner");
  owners.add("viewer:" + trainingChat.id);
  await expect(service.assertChatAccess(props)).resolves.toBeUndefined();
  await expect(
    service.assertChatAccess({ ...props, settingsOperation: "members" }),
  ).rejects.toThrow("employee and trainer");
});

it("lets the current store owner manage the task roster and rejects a former owner with a stale chat grant", async () => {
  const { service, owners, storeOwners, hasGrant } = fixture();
  const request = {
    subjectId: "viewer",
    chatId: "other-order",
    edit: true,
    settingsOperation: "members",
  } as const;
  storeOwners.add("viewer");
  hasGrant.mockResolvedValue(false);
  await expect(service.assertChatAccess(request)).resolves.toMatchObject({
    staff: true,
    taskChatScope: { storeId: "store", taskId: "theirs" },
  });
  storeOwners.delete("viewer");
  owners.add("viewer:other-order");
  hasGrant.mockResolvedValue(true);
  await expect(service.assertChatAccess(request)).rejects.toThrow("Not Found");
});
