import { isSocialMessageExcludedFromOpenRouter } from "@sps/social/models/message/sdk/model";

import type { ITaskWorkflow as CrmTask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import { Service as Delivery } from "../delivery";
import { Service } from "./index";

function fixture() {
  const task = {
    id: "task",
    storeId: "store",
    orderId: "order",
    customerId: "buyer",
    status: "closed",
    outcome: "completed",
  } as CrmTask;
  const members = [{ profileId: "buyer-profile" }];
  const messages: Array<{ sourceSystemId?: string; description: string }> = [];
  const work = { id: "work", variant: "default" };
  const support = {
    id: "support",
    variant: "default",
  };
  const threads = [work];
  const taskLinks = [{ threadId: work.id, crmModuleTaskId: task.id }];
  const authors: Array<{ profileId: string; messageId: string }> = [];
  const threadMessages: Array<{ threadId: string; messageId: string }> = [];
  const placements: Array<{
    chatId: string;
    threadId: string;
    variant: string;
  }> = [];
  const findThread = jest.fn(async ({ params }) => {
    const filter = params.filters.and[0];
    if (filter.column === "id") {
      return filter.value.includes(work.id) ? [work] : [];
    }
    return placements.length ? [support] : [];
  });
  const createThread = jest.fn(async ({ data }) => {
    Object.assign(support, data);
    threads.push(support);
    return support;
  });
  const updateThread = jest.fn(async ({ id, data }) => {
    const thread = id === support.id ? support : work;
    thread.variant = data.variant;
    return thread;
  });
  const createPlacement = jest.fn(async ({ data }) => placements.push(data));
  const createAuthor = jest.fn(async ({ data }) => authors.push(data));
  const createWorkMessage = jest.fn(async (data) => {
    const message = { ...data, id: `message-${messages.length}` };
    messages.push(message);
    return message;
  });
  const service = new Service({
    findById: async ({ id }: { id: string }) => ({ id, variant: "default" }),
    storeAccess: { humanStoreOwnerIds: async () => ["owner"] },
    storeEmployees: { ensureActorProfile: async () => "owner-profile" },
    module: {
      subjectsToEcommerceModuleStores: {
        find: async () => [{ subjectId: "owner" }],
      },
      subjectsToSocialModuleProfiles: {
        find: async ({ params }) => {
          const [filter] = params.filters.and;
          if (filter.column === "subjectId") {
            return [
              {
                socialModuleProfileId: filter.value + "-profile",
                variant: "default",
              },
            ];
          }
          const profileId = filter.value;
          return [{ subjectId: profileId.split("-")[0], variant: "default" }];
        },
      },
    },
    modules: {
      crm: {
        task: {
          findById: async () => task,
          find: async () => [task],
          withTask: async (
            _: unknown,
            run: (current: CrmTask) => Promise<unknown>,
          ) => run(task),
        },
      },
      social: {
        threadsToCrmModuleTasks: {
          channels: async () => [
            { chatId: "chat", threadId: "work", crmModuleTaskId: task.id },
          ],
          create: async ({ data }) => taskLinks.push(data),
          find: async ({ params }) =>
            taskLinks.filter((link) =>
              params.filters.and.every(({ column, value }) =>
                Array.isArray(value)
                  ? value.includes(link[column])
                  : link[column] === value,
              ),
            ),
        },
        chatsToThreads: {
          create: createPlacement,
          find: async () => placements,
        },
        thread: {
          create: createThread,
          find: findThread,
          findById: async () => support,
          update: updateThread,
        },
        profile: { findById: async () => ({ variant: "default" }) },
        profilesToChats: {
          find: async ({ params }) =>
            members.filter(({ profileId }) =>
              params.filters.and.some(({ value }) => value === profileId),
            ),
          create: async ({ data }) => members.push(data),
        },
        message: {
          createWorkMessage,
          find: async ({ params }) =>
            messages.filter(({ sourceSystemId }) =>
              params.filters.and.some(({ value }) =>
                Array.isArray(value)
                  ? value.includes(sourceSystemId)
                  : value === sourceSystemId,
              ),
            ),
        },
        profilesToMessages: { create: createAuthor },
        chatsToMessages: { create: jest.fn() },
        threadsToMessages: {
          append: jest.fn(async ({ data }) => threadMessages.push(data)),
          find: jest.fn().mockResolvedValue([{ id: "placement" }]),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  return {
    createThread,
    createPlacement,
    createAuthor,
    createWorkMessage,
    threads,
    placements,
    messages,
    authors,
    threadMessages,
    support,
    updateThread,
    service,
    task,
  };
}

it("creates the support thread and owner-authored greeting only once for a completed order", async () => {
  const f = fixture();
  await expect(
    f.service.ensure({ ...f.task, status: "active" }),
  ).resolves.toBeUndefined();
  expect(f.threads).toEqual([{ id: "work", variant: "default" }]);
  expect(f.messages).toEqual([]);
  expect(f.placements).toEqual([]);
  await expect(f.service.ensure(f.task)).resolves.toBe("support");
  await expect(f.service.ensure(f.task)).resolves.toBe("support");
  expect(f.threads).toEqual([
    { id: "work", variant: "closed" },
    expect.objectContaining({
      id: "support",
      title: "Поддержка",
      variant: "support",
    }),
  ]);
  expect(f.placements).toEqual([
    {
      chatId: "chat",
      threadId: "support",
      variant: "order-support",
    },
  ]);
  expect(f.messages).toEqual([
    expect.objectContaining({
      id: "message-0",
      description: expect.stringContaining("Спасибо за заказ!"),
    }),
  ]);
  expect(f.authors).toEqual([
    { profileId: "owner-profile", messageId: "message-0" },
  ]);
  expect(f.threadMessages).toEqual([
    { threadId: "support", messageId: "message-0" },
  ]);
});

it("promotes an existing support thread and keeps it private without replacing its link", async () => {
  const f = fixture();
  await f.service.ensure(f.task);
  f.support.variant = "default";
  const greeting = { ...f.messages[0] };

  await expect(f.service.prepareChat("worker", "chat")).resolves.toEqual(
    new Map(),
  );
  await expect(f.service.prepareChat("buyer", "chat")).resolves.toEqual(
    new Map([["task", "support"]]),
  );
  expect(f.threads).toEqual([
    { id: "work", variant: "closed" },
    expect.objectContaining({ id: "support", variant: "support" }),
  ]);
  expect(f.placements).toEqual([
    {
      chatId: "chat",
      threadId: "support",
      variant: "order-support",
    },
  ]);
  expect(f.messages).toEqual([greeting]);
});

it("accepts and de-duplicates buyer and owner replies with no provider metadata", async () => {
  const f = fixture();
  await f.service.ensure(f.task);
  const input = {
    chatId: "chat",
    threadId: "support",
    text: "Вопрос по заказу",
    sourceSystemId: "request",
  };
  const buyer = { ...input, customerId: "buyer", profileId: "buyer-profile" };
  const message = await f.service.send(buyer);
  expect(message).toEqual(f.messages[1]);
  await expect(f.service.send(buyer)).resolves.toEqual(message);
  await expect(
    f.service.matchesCustomerSource({
      customerId: "buyer",
      threadId: "support",
      sourceSystemId: input.sourceSystemId,
    }),
  ).resolves.toBe(true);
  await expect(
    f.service.matchesCustomerSource({
      customerId: "owner",
      threadId: "support",
      sourceSystemId: input.sourceSystemId,
    }),
  ).resolves.toBe(false);
  await expect(
    f.service.send({ ...buyer, text: "Другой текст" }),
  ).rejects.toThrow("another message");
  await expect(
    f.service.send({
      ...input,
      customerId: "worker",
      profileId: "worker-profile",
    }),
  ).rejects.toThrow("Order support is unavailable");
  await expect(
    f.service.send({
      ...input,
      customerId: "owner",
      profileId: "buyer-profile",
    }),
  ).rejects.toThrow("Order support is unavailable");
  const queue = jest
    .spyOn(Delivery.prototype, "queue")
    .mockResolvedValue(undefined);
  try {
    const owner = {
      ...input,
      customerId: "owner",
      profileId: "owner-profile",
      text: "Ответ владельца",
    };
    const response = await f.service.send(owner);
    expect(response).toEqual(f.messages[2]);
    await expect(f.service.send(owner)).resolves.toEqual(response);
    expect(queue).toHaveBeenCalledTimes(1);
    expect(queue).toHaveBeenCalledWith({
      customerId: "buyer",
      chatId: "chat",
      threadId: "support",
      message: response,
    });
  } finally {
    queue.mockRestore();
  }
  expect(f.messages).toEqual([
    expect.objectContaining({ id: "message-0" }),
    expect.objectContaining({
      id: "message-1",
      description: input.text,
      sourceSystemId: expect.any(String),
    }),
    expect.objectContaining({
      id: "message-2",
      description: "Ответ владельца",
      sourceSystemId: expect.any(String),
    }),
  ]);
  expect(f.messages[1].sourceSystemId).not.toBe(f.messages[2].sourceSystemId);
  expect(f.authors).toEqual([
    { profileId: "owner-profile", messageId: "message-0" },
    { profileId: "buyer-profile", messageId: "message-1" },
    { profileId: "owner-profile", messageId: "message-2" },
  ]);
  expect(f.threadMessages).toEqual([
    { threadId: "support", messageId: "message-0" },
    { threadId: "support", messageId: "message-1" },
    { threadId: "support", messageId: "message-2" },
  ]);
  for (const savedMessage of f.messages) {
    expect(
      "metadata" in savedMessage &&
        isSocialMessageExcludedFromOpenRouter(savedMessage.metadata),
    ).toBe(true);
  }
});
