import { fitWorkMessages } from "@sps/shared-third-parties";
import { randomUUID } from "node:crypto";
import type { IFunnelStage } from "@sps/crm/models/funnel/sdk/model";
import { storefrontConsultationPrefix } from "@sps/rbac/models/subject/sdk/model";
import { Service } from "./index";

it("refuses new messages in the completed order thread without invoking work", async () => {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    orderId: randomUUID(),
    customerId: randomUUID(),
    status: "closed",
    outcome: "completed",
  };
  const input = {
    customerId: task.customerId,
    chatId: randomUUID(),
    threadId: randomUUID(),
    profileId: randomUUID(),
    sourceSystemId: randomUUID(),
    text: "Спасибо за итоговый бриф.",
    hasAttachments: false,
  };
  const message = {
    id: randomUUID(),
    description: input.text,
    variant: "customer-work",
  };
  const createWorkMessage = jest.fn().mockResolvedValue(message);
  const createPlacement = jest.fn();
  const service = new Service({
    repository: { withSubjectLock: jest.fn(async (_, callback) => callback()) },
    module: {
      subjectsToSocialModuleProfiles: {
        find: jest.fn().mockResolvedValue([{ variant: "default" }]),
      },
    },
    modules: {
      crm: {
        task: {
          findById: jest.fn().mockResolvedValue(task),
          withTask: jest.fn(async (_, callback) => callback(task)),
        },
      },
      social: {
        chatsToCrmModuleTasks: {
          forThread: jest.fn().mockResolvedValue({ crmModuleTaskId: task.id }),
        },
        profilesToChats: { find: jest.fn().mockResolvedValue([{}]) },
        message: { createWorkMessage, find: async () => [] },
        profilesToMessages: {
          create: createPlacement,
          find: jest.fn().mockResolvedValue([{ profileId: input.profileId }]),
        },
        threadsToMessages: {
          append: createPlacement,
          find: jest.fn().mockResolvedValue([{}]),
        },
        chatsToMessages: { create: createPlacement },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const internals = service as unknown as {
    channel: () => Promise<{ chatId: string; threadId: string }>;
  };
  jest
    .spyOn(internals, "channel")
    .mockResolvedValue({ chatId: input.chatId, threadId: input.threadId });
  jest.spyOn(service, "pendingOrderCheckout").mockResolvedValue(undefined);
  const wake = jest.spyOn(service, "wakePendingWork");

  await expect(service.messageFromThread(input)).rejects.toThrow("read-only");
  expect(createWorkMessage).not.toHaveBeenCalled();
  expect(createPlacement).not.toHaveBeenCalled();
  expect(wake).not.toHaveBeenCalled();
});

function resumptionFixture() {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    stageId: "current",
    publicationId: randomUUID(),
    status: "active",
    assigneeKind: "ai",
    assigneeId: randomUUID(),
    assignmentRevision: 4,
    revision: 10,
    customerId: randomUUID(),
  } as Parameters<Service["resumeAssignedReply"]>[0];
  const message = {
    id: randomUUID(),
    variant: "customer-work",
    description: "",
    metadata: {
      customerWorkAttachments: [
        {
          id: randomUUID(),
          name: "reference.png",
          mimeType: "image/png",
          digest: "a".repeat(64),
        },
      ],
    },
  };
  const source = {
    id: randomUUID(),
    kind: "customer-message",
    taskId: task.id,
    revision: 7,
    detail: { messageId: message.id },
  };
  const resumed = {
    id: randomUUID(),
    kind: "customer-work-resumed",
    pending: true,
    createdAt: new Date(),
    taskId: task.id,
    causeId: null,
    actorKind: "system",
    operationKey: `resume-work:${task.assignmentRevision}`,
    revision: 11,
    assignmentRevision: task.assignmentRevision,
    detail: {
      stageId: task.stageId,
      publicationId: task.publicationId,
      assigneeId: task.assigneeId,
    },
  };
  const queue = {
    pendingEvents: jest.fn().mockResolvedValue([resumed]),
    setPending: jest.fn(),
    finishPending: jest.fn(),
  };
  const funnel = jest.fn().mockResolvedValue({
    definition: {
      workFunding: { payer: "store-owner" },
      stages: [{ id: "current", actions: [] }],
    },
  });
  const queueStageEntry = jest.fn().mockResolvedValue({
    task: { ...task, revision: 11 },
    event: { id: randomUUID(), kind: "stage-entry", detail: {} },
  });
  const resumeCustomerWork = jest.fn().mockResolvedValue({
    task: { ...task, revision: resumed.revision },
    event: resumed,
  });
  const findEvent = jest.fn().mockResolvedValue(resumed);
  const current = jest.fn().mockResolvedValue(task);
  const findOrderWork = jest.fn();
  const pendingStageEntries = jest.fn().mockResolvedValue([]);
  const atPublication = jest.fn().mockResolvedValue(true);
  const scope = jest.fn().mockResolvedValue({
    task,
    message,
    publishedAt: new Date().toISOString(),
    chatId: "chat",
    threadId: "thread",
    authors: ["customer"],
    profiles: new Map([
      [task.customerId, ["customer"]],
      [task.assigneeId!, ["agent"]],
    ]),
  });
  const service = new Service({
    messageDelivery: { scope },
    repository: { activeAtPublication: atPublication },
    executionStages: {
      pendingStageEntries,
      hasTerminalMessageWork: jest.fn().mockResolvedValue(false),
    },
    workLedger: { customerRequest: jest.fn().mockResolvedValue(undefined) },
    modules: {
      social: {
        action: { findById: async () => null },
        message: { find: jest.fn().mockResolvedValue([]) },
        threadsToMessages: {
          find: jest.fn().mockResolvedValue([{ threadId: "thread" }]),
        },
        chatsToCrmModuleTasks: {
          forThread: jest.fn().mockResolvedValue({ crmModuleTaskId: task.id }),
        },
      },
      crm: {
        task: {
          withTask: async (
            _scope: unknown,
            run: (current: typeof task) => Promise<boolean>,
          ) => run(task),
          getFunnel: funnel,
          queueStageEntry,
          resumeCustomerWork,
          findById: current,
          get: current,
          assignmentForWork: async (value: typeof task) => value,
        },
        tasksToStages: {
          ...queue,
          stateForTask: async () => ({ variant: "current" }),
          hasEarlierStageWork: jest.fn().mockResolvedValue(false),
          findEvents: jest.fn(async ({ params }) =>
            params.filters.and.some(
              (filter: { column: string; method: string }) =>
                filter.column === "id" && filter.method === "inArray",
            )
              ? [await findEvent()]
              : [source],
          ),
          findByIdEvent: findEvent,
        },
      },
      ecommerce: {
        order: { work: { findByOrder: findOrderWork } },
        storesToCrmModuleFunnels: {
          taskScopes: jest.fn().mockResolvedValue([]),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  jest
    .spyOn(
      service as unknown as { storeWorker: () => Promise<boolean> },
      "storeWorker",
    )
    .mockResolvedValue(true);
  const readInput = jest
    .spyOn(
      service as unknown as {
        readInput: () => Promise<{ read: boolean; profileId: string }>;
      },
      "readInput",
    )
    .mockResolvedValue({ read: false, profileId: randomUUID() });
  const workFunding = jest.spyOn(service, "workFunding").mockResolvedValue({
    payer: "store-owner",
    currencyId: "usd",
  });
  jest
    .spyOn(service, "workspaceChannel")
    .mockResolvedValue({ threadId: "thread" } as Awaited<
      ReturnType<Service["workspaceChannel"]>
    >);
  const internals = service as unknown as {
    messages: (threadId: string) => Promise<unknown[]>;
    customerProfiles: () => Promise<Set<string>>;
    knowledge: { expert: () => Promise<{ conflict: boolean }> };
  };
  jest.spyOn(internals, "knowledge", "get").mockReturnValue({
    expert: jest.fn().mockResolvedValue({ conflict: false }),
  });
  jest
    .spyOn(internals, "customerProfiles")
    .mockResolvedValue(new Set(["customer"]));
  const placement = { message, profileId: "customer", linkedAt: new Date(0) };
  const messages = jest
    .spyOn(internals, "messages")
    .mockResolvedValue([placement]);
  return {
    service,
    scope,
    atPublication,
    readInput,
    workFunding,
    task,
    message,
    placement,
    source,
    resumed,
    queue,
    queueStageEntry,
    funnel,
    resumeCustomerWork,
    messages,
    current,
    findOrderWork,
    findEvent,
    pendingStageEntries,
  };
}

it("rejects an explicit model override before writing to a fixed stage", async () => {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    stageId: "fixed",
    customerId: randomUUID(),
    status: "active",
  };
  const chatId = randomUUID();
  const threadId = randomUUID();
  const resolveWork = jest.fn();
  const createWorkMessage = jest.fn();
  const service = new Service({
    repository: { withSubjectLock: jest.fn(async (_, callback) => callback()) },
    providerConnections: { resolveWork },
    modules: {
      crm: {
        task: {
          withTask: jest.fn(async (_, callback) => callback(task)),
          getFunnel: jest.fn().mockResolvedValue({
            definition: {
              stages: [
                { id: task.stageId, provider: { modelId: "gpt-6.2-astra" } },
              ],
            },
          }),
        },
        tasksToStages: { byOperation: jest.fn() },
      },
      social: {
        chatsToCrmModuleTasks: {
          channels: jest.fn().mockResolvedValue([{ chatId, threadId }]),
        },
        message: { createWorkMessage, find: async () => [] },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const internals = service as unknown as {
    checkout: { context: () => Promise<undefined> };
    chatDecision: () => Promise<undefined>;
    recordActivity: (
      customerId: string,
      command: { operation: "message"; operationKey: string; text: string },
      author: {
        profileId: string;
        requestMetadata: { provider: { modelId: string } };
      },
    ) => Promise<unknown>;
  };
  jest
    .spyOn(service, "assignStageEmployee")
    .mockImplementation(async (current) => current);
  jest.spyOn(internals, "checkout", "get").mockReturnValue({
    context: jest.fn().mockResolvedValue(undefined),
  });
  jest.spyOn(internals, "chatDecision").mockResolvedValue(undefined);

  jest
    .spyOn(service, "workFunding")
    .mockResolvedValue({ payer: "store-owner", currencyId: "usd" });
  await expect(
    internals.recordActivity(
      task.customerId,
      {
        operation: "message",
        operationKey: "message",
        text: "Check the brief",
      },
      {
        profileId: randomUUID(),
        requestMetadata: { provider: { modelId: "gpt-4o" } },
      },
    ),
  ).rejects.toThrow("This stage has a fixed model");
  expect(resolveWork).not.toHaveBeenCalled();
  expect(createWorkMessage).not.toHaveBeenCalled();
});

it("reviews a returned assignment once under its revision without naming a customer message", async () => {
  const f = resumptionFixture();
  await expect(
    f.service.resumeAssignedReply(f.task, "manager"),
  ).resolves.toMatchObject({ revision: 11 });
  expect(f.resumeCustomerWork).toHaveBeenCalledWith({
    taskId: f.task.id,
    storeId: f.task.storeId,
    actorId: "manager",
    assigneeId: f.task.assigneeId,
    expectedRevision: f.task.revision,
    expectedAssignmentRevision: f.task.assignmentRevision,
    operationKey: `resume-work:${f.task.assignmentRevision}`,
  });
  expect(f.messages).not.toHaveBeenCalled();
});

it("selects only the eligible unread Social input using its thread, author and assignment at publication", async () => {
  const f = resumptionFixture();
  const wake = {
    messageId: f.message.id,
    threadId: "thread",
    subjectId: f.task.assigneeId!,
  };
  await expect(f.service.pendingForMessage(wake)).resolves.toMatchObject({
    eventId: f.message.id,
    messageId: f.message.id,
  });
  expect(f.findEvent).not.toHaveBeenCalled();
  await expect(
    f.service.pendingForMessage({ ...wake, threadId: "another" }),
  ).resolves.toBeNull();
  f.atPublication.mockResolvedValueOnce(false);
  await expect(f.service.pendingForMessage(wake)).resolves.toBeNull();
  f.readInput.mockResolvedValueOnce({ read: true, profileId: "agent" });
  await expect(f.service.pendingForMessage(wake)).resolves.toBeNull();
  f.scope.mockResolvedValueOnce({ ...(await f.scope()), authors: ["other"] });
  await expect(f.service.pendingForMessage(wake)).resolves.toBeNull();
  expect(f.resumeCustomerWork).not.toHaveBeenCalled();
});

it("starts an assigned order stage without a buyer message", async () => {
  const f = resumptionFixture();
  const start = jest
    .spyOn(
      f.service as unknown as { startReplyAction: () => Promise<void> },
      "startReplyAction",
    )
    .mockResolvedValue();
  const task = { ...f.task, orderId: randomUUID() };
  jest.spyOn(f.service, "wakePendingWork").mockImplementation(() => {});
  await expect(f.service.queueStageEntry(task)).resolves.toMatchObject({
    revision: 11,
  });
  expect(f.queueStageEntry).toHaveBeenCalledWith(task);
  expect(f.service.wakePendingWork).toHaveBeenCalledWith(task.id);
  expect(start).toHaveBeenCalled();
  expect(f.messages).not.toHaveBeenCalled();
  expect(f.resumeCustomerWork).not.toHaveBeenCalled();
});

it("rejects a stale handback after a different stage became current", async () => {
  const f = resumptionFixture();
  await expect(f.service.listPendingWork()).resolves.toMatchObject([
    { eventId: f.resumed.id },
  ]);
  f.current.mockResolvedValue({ ...f.task, stageId: "other" });
  await expect(f.service.listPendingWork()).resolves.toEqual([]);
  expect(f.queue.finishPending).toHaveBeenCalled();
});

it("resumes a Decision destination by its accepted Social input and rejects a different stage revision", async () => {
  const f = resumptionFixture();
  const entry = {
    eventId: f.message.id,
    taskId: f.task.id,
    stageStateId: randomUUID(),
    stageRevision: 11,
    assignmentRevision: f.task.assignmentRevision,
    assigneeId: f.task.assigneeId,
  };
  f.pendingStageEntries.mockResolvedValue([entry]);
  const work = (await f.service.stageEntryContinuation(f.message.id))!;
  expect(work).toMatchObject({
    messageId: f.message.id,
    stageEntry: { messageId: f.message.id, stageRevision: 11 },
  });
  await expect(f.service.stageEntryInput(work, f.task)).resolves.toMatchObject({
    id: f.message.id,
  });
  const atHandover = await f.scope();
  f.scope.mockResolvedValue({
    ...atHandover,
    task: {
      ...f.task,
      assigneeId: randomUUID(),
      assigneeKind: "human",
      assignmentRevision: f.task.assignmentRevision + 1,
    },
  });
  // Independent resumption obtains the accepted assignment via assignmentForWork.
  await expect(f.service.stageEntryInput(work)).resolves.toMatchObject({
    id: f.message.id,
    assignmentRevision: f.task.assignmentRevision,
  });
  f.pendingStageEntries.mockResolvedValue([{ ...entry, stageRevision: 12 }]);
  await expect(f.service.stageEntryInput(work, f.task)).rejects.toThrow(
    "task has changed",
  );
  expect(f.findEvent).not.toHaveBeenCalled();
});

it("skips inactive or unfunded tasks and resumes paid revisions only on the matching order", async () => {
  const f = resumptionFixture();
  await expect(
    f.service.resumeAssignedReply({ ...f.task, status: "closed" }, "manager"),
  ).resolves.toBeUndefined();
  await expect(
    f.service.resumeAssignedReply(
      { ...f.task, assigneeKind: "human" },
      "manager",
    ),
  ).resolves.toBeUndefined();
  f.funnel.mockResolvedValueOnce({
    definition: { stages: [{ id: f.task.stageId }] },
  });
  f.workFunding.mockResolvedValueOnce(undefined);
  await expect(
    f.service.resumeAssignedReply(f.task, "manager"),
  ).resolves.toBeUndefined();
  expect(f.resumeCustomerWork).not.toHaveBeenCalled();

  f.funnel.mockResolvedValue({
    definition: {
      workFunding: { payer: "store-owner" },
      stages: [{ id: f.task.stageId, output: "image" }],
    },
  });
  const orderId = randomUUID();
  const paidOrder = {
    kind: "individual-service",
    orderId,
    taskId: f.task.id,
    storeId: f.task.storeId,
    customerId: f.task.customerId,
    paid: { id: randomUUID() },
  };
  f.findOrderWork.mockResolvedValueOnce({ ...paidOrder, taskId: randomUUID() });
  await expect(
    f.service.resumeAssignedReply({ ...f.task, orderId }, "manager"),
  ).resolves.toBeUndefined();
  expect(f.resumeCustomerWork).not.toHaveBeenCalled();
  f.findOrderWork.mockResolvedValueOnce(paidOrder);
  await expect(
    f.service.resumeAssignedReply({ ...f.task, orderId }, "manager"),
  ).resolves.toMatchObject({ id: f.task.id, revision: f.resumed.revision });
  expect(f.findOrderWork).toHaveBeenCalledWith(orderId);
  expect(f.resumeCustomerWork).toHaveBeenCalledTimes(1);
});

it("uses the buyer’s public profile in the exact task conversation", async () => {
  const task = {
    id: "task",
    customerId: "buyer",
    openingKey: "legacy",
  } as Parameters<Service["workspaceCustomerName"]>[0];
  const members = jest.fn().mockResolvedValue([
    { chatId: "chat", profileId: "buyer-in-chat" },
    { chatId: "chat", profileId: "store-agent" },
    { chatId: "other", profileId: "unrelated-buyer-profile" },
  ]);
  const findProfile = jest
    .fn()
    .mockResolvedValue({ variant: "default", title: { ru: "Марина Лапина" } });
  const service = new Service({
    module: {
      subjectsToSocialModuleProfiles: {
        find: jest.fn().mockResolvedValue([
          {
            subjectId: "buyer",
            socialModuleProfileId: "unrelated-buyer-profile",
            variant: "default",
          },
          {
            subjectId: "buyer",
            socialModuleProfileId: "buyer-in-chat",
            variant: "telegram",
          },
          {
            subjectId: "agent",
            socialModuleProfileId: "store-agent",
            variant: "default",
          },
        ]),
      },
    },
    modules: {
      social: {
        profilesToChats: { find: members },
        profile: { findById: findProfile },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  await expect(service.workspaceCustomerName(task, "chat")).resolves.toBe(
    "Марина Лапина",
  );
  expect(findProfile).toHaveBeenCalledWith({ id: "buyer-in-chat" });
  members.mockResolvedValueOnce([
    { chatId: "chat", profileId: "buyer-in-chat" },
    { chatId: "chat", profileId: "unrelated-buyer-profile" },
  ]);
  await expect(
    service.workspaceCustomerName(task, "chat"),
  ).resolves.toBeUndefined();
  expect(findProfile).toHaveBeenCalledTimes(1);
});

function ordinaryChat() {
  const profiles = {
    buyer: { id: "buyer", variant: "default" },
    assistant: { id: "assistant", variant: "artificial-intelligence" },
  };
  const resolve = jest.fn().mockResolvedValue({
    id: "consultation",
    revision: 7,
    definition: {
      initialStageId: "answer",
      workFunding: { payer: "store-owner" },
      stages: [{ id: "answer" }],
    },
  });
  const service = new Service({
    findById: jest.fn(async ({ id }) => ({
      id,
      variant: id === "store-agent" ? "agent" : "default",
    })),
    module: {
      subjectsToSocialModuleProfiles: {
        find: jest
          .fn()
          .mockResolvedValue([
            { subjectId: "store-agent", variant: "default" },
          ]),
      },
      subjectsToEcommerceModuleStores: {
        findWithCustomers: jest
          .fn()
          .mockResolvedValue([
            { ecommerceModuleStoreId: "store", variant: "crm-agent" },
          ]),
      },
    },
    modules: {
      ecommerce: {
        storesToProductsToCrmModuleFunnels: { resolve },
        storesToProducts: {
          find: jest.fn().mockResolvedValue([
            {
              id: "consulting-offer",
              storeId: "store",
              productId: "consulting-product",
              variant: "default",
              settings: { standalone: true },
            },
          ]),
          workFunding: jest
            .fn()
            .mockResolvedValue({ currencyId: "usd", reserveUsd: "2" }),
        },
        product: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: "consulting-product", kind: "service" }),
        },
        store: {
          findById: jest.fn().mockResolvedValue({ slug: "ordinary-store" }),
        },
      },
      social: {
        threadsToEcommerceModuleProducts: {
          find: jest.fn().mockResolvedValue([]),
        },
        chat: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: "chat", variant: "default" }),
        },
        chatsToThreads: {
          find: jest
            .fn()
            .mockResolvedValue([{ chatId: "chat", threadId: "thread" }]),
        },
        profilesToChats: {
          find: jest
            .fn()
            .mockResolvedValue([
              { profileId: "buyer" },
              { profileId: "assistant" },
            ]),
        },
        profile: {
          findById: jest.fn(
            async ({ id }: { id: keyof typeof profiles }) => profiles[id],
          ),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const intake = service as unknown as {
    threadSelection(input: {
      customerId: string;
      chatId: string;
      threadId: string;
      profileId: string;
    }): Promise<unknown>;
  };
  return {
    resolve,
    select: () =>
      intake.threadSelection({
        customerId: "customer",
        chatId: "chat",
        threadId: "thread",
        profileId: "buyer",
      }),
  };
}

it("selects the current consultation funnel for an authorized agent in an ordinary Social chat", async () => {
  const { resolve, select } = ordinaryChat();
  await expect(select()).resolves.toEqual({
    storeId: "store",
    funnelId: "consultation",
    expectedFunnelRevision: 7,
    assigneeId: "store-agent",
  });
  expect(resolve).toHaveBeenCalledWith({
    storeId: "store",
    kind: "consultation",
  });
});

it("does not open an order when the store has no consultation funnel", async () => {
  const { resolve, select } = ordinaryChat();
  resolve.mockResolvedValue(null);
  await expect(select()).resolves.toBeNull();
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(resolve).toHaveBeenCalledWith({
    storeId: "store",
    kind: "consultation",
  });
});

function assignmentFixture() {
  const task = {
    id: "task",
    storeId: "store",
    customerId: "customer",
    stageId: "cover",
    status: "active",
    revision: 7,
    assignmentRevision: 1,
    assigneeId: "assistant",
    assigneeKind: "ai",
    assignmentExpiresAt: null,
  } as Parameters<Service["assignStageEmployee"]>[0];
  const assigned = {
    ...task,
    assignmentRevision: 2,
    assigneeId: "store-agent",
  };
  const stage = {
    id: "cover",
    name: "Cover",
    instruction: "",
    actions: [],
    defaultAssigneeSubjectId: assigned.assigneeId!,
    skillIds: ["selected"],
  };
  const assignment = jest.fn().mockResolvedValue(assigned);
  const events = jest.fn().mockResolvedValue([
    {
      actorId: task.customerId,
      actorKind: "manager",
      operationKey: `assign-assistant:${task.id}`,
    },
  ]);
  const grants = jest.fn().mockResolvedValue([{ variant: "crm-agent" }]);
  const service = new Service({
    findById: jest
      .fn()
      .mockResolvedValue({ id: assigned.assigneeId, variant: "agent" }),
    module: {
      subjectsToEcommerceModuleStores: {
        find: grants,
        findWithCustomers: grants,
      },
    },
    modules: {
      crm: {
        task: {
          assign: assignment,
          getFunnel: jest.fn().mockResolvedValue({ kind: "consultation" }),
        },
        tasksToStages: { findEvents: events },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const ensure = jest
    .spyOn(service, "ensureAssignedAgentInThread")
    .mockResolvedValue(undefined);
  return { service, task, assigned, stage, assignment, events, grants, ensure };
}

it("uses the configured skill stage's agent after the automatic assistant assignment", async () => {
  const { service, task, assigned, stage, assignment, ensure } =
    assignmentFixture();
  const notify = jest.fn().mockResolvedValue(undefined);
  await expect(
    service.assignStageEmployee(task, stage, notify),
  ).resolves.toEqual(assigned);
  expect(assignment).toHaveBeenCalledWith(
    expect.objectContaining({
      expectedRevision: task.revision,
      assigneeId: stage.defaultAssigneeSubjectId,
      assigneeKind: "ai",
    }),
    "system",
  );
  expect(notify.mock.invocationCallOrder[0]).toBeLessThan(
    assignment.mock.invocationCallOrder[0],
  );
  expect(ensure).toHaveBeenCalledWith(assigned);
});

it("uses the configured stage agent when the stage has no selected skills", async () => {
  const { service, task, assigned, stage, ensure } = assignmentFixture();

  await expect(
    service.assignStageEmployee(task, { ...stage, skillIds: [] }),
  ).resolves.toEqual(assigned);
  expect(ensure).toHaveBeenCalledWith(assigned);
});

it("preserves manual assignments, human takeover and an agent outside the store", async () => {
  const { service, task, stage, assignment, events, grants } =
    assignmentFixture();
  const human = { ...task, assigneeKind: "human" as const };
  events.mockResolvedValueOnce([
    { actorId: "manager", actorKind: "manager", operationKey: "takeover" },
  ]);
  await expect(service.assignStageEmployee(human, stage)).resolves.toEqual(
    human,
  );

  events.mockResolvedValueOnce([
    { actorId: "manager", actorKind: "manager", operationKey: "manual" },
  ]);
  await expect(service.assignStageEmployee(task, stage)).resolves.toBe(task);
  expect(grants).not.toHaveBeenCalled();

  grants.mockResolvedValueOnce([]);
  await expect(service.assignStageEmployee(task, stage)).rejects.toThrow(
    "no longer available",
  );
  expect(assignment).not.toHaveBeenCalled();
});

it("assigns the new stage employee when a legacy task enters without an assignee", async () => {
  const { service, task, assigned, stage, events, assignment } =
    assignmentFixture();
  events.mockResolvedValueOnce([]);
  await expect(
    service.assignStageEmployee(
      { ...task, assigneeId: null, assigneeKind: null },
      stage,
    ),
  ).resolves.toEqual(assigned);
  expect(events).toHaveBeenCalledTimes(1);
  expect(assignment).toHaveBeenCalledWith(
    expect.objectContaining({ assigneeId: stage.defaultAssigneeSubjectId }),
    "system",
  );
});

it("assigns the selected destination's employee during an administrative migration", async () => {
  const { service, task, stage, assigned, assignment, events, ensure } =
    assignmentFixture();
  events.mockResolvedValueOnce([]);
  const previous = {
    ...task,
    assigneeKind: "human" as const,
    assigneeId: "manual-assignee",
    assignmentExpiresAt: new Date(0),
  };
  await expect(
    service.assignStageEmployee(previous, stage, undefined, "migration"),
  ).resolves.toEqual(assigned);
  expect(assignment).toHaveBeenCalledWith(
    expect.objectContaining({
      assigneeId: stage.defaultAssigneeSubjectId,
      expectedRevision: previous.revision,
    }),
    "system",
  );
  expect(ensure).toHaveBeenCalledWith(assigned);
});

it("keeps a requested handoff unassigned when a buyer sends another message", async () => {
  const { service, task, stage, events, assignment, ensure } =
    assignmentFixture();
  const pending = {
    ...task,
    assigneeId: null,
    assigneeKind: null,
    assignmentRevision: 3,
  };
  events.mockResolvedValueOnce([{ kind: "customer-handoff-requested" }]);
  await expect(
    service.assignStageEmployee(pending, stage, undefined, false),
  ).resolves.toBe(pending);
  expect(events).toHaveBeenCalledWith({
    params: {
      limit: 1,
      filters: {
        and: [
          { column: "taskId", method: "eq", value: task.id },
          { column: "kind", method: "eq", value: "customer-handoff-requested" },
          {
            column: "assignmentRevision",
            method: "eq",
            value: pending.assignmentRevision,
          },
        ],
      },
    },
  });
  expect(assignment).not.toHaveBeenCalled();
  expect(ensure).not.toHaveBeenCalled();
});

function workspaceOrder() {
  const storeId = "store";
  const orderId = "order";
  const customerId = "customer";
  const actorId = "staff";
  const productId = "product";
  const offerId = "offer";
  const task = { id: "task", orderId, storeId, customerId, productId, offerId };
  const findTasks = jest.fn(async () => [] as (typeof task)[]);
  const findsStores = jest.fn(async () => [{ storeId }]);
  const findOwners = jest.fn(async () => [{ subjectId: customerId }]);
  const service = new Service({
    module: { subjectsToEcommerceModuleOrders: { find: findOwners } },
    modules: {
      ecommerce: {
        order: {
          findById: jest.fn(async () => ({ id: orderId })),
          work: { findByOrder: jest.fn(async () => undefined) },
        },
        storesToOrders: { find: findsStores },
        ordersToProducts: {
          findSelection: jest.fn(async () => [{ productId, offerId }]),
        },
      },
      crm: { task: { find: findTasks, get: jest.fn(async () => task) } },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const open = jest
    .spyOn(
      service as unknown as {
        open: (...args: unknown[]) => Promise<{ taskId: string }>;
      },
      "open",
    )
    .mockResolvedValue({ taskId: task.id });
  return {
    service,
    open,
    findTasks,
    findsStores,
    findOwners,
    task,
    scope: { actorId, storeId, orderId, canManageTasks: true },
  };
}

it("resolves the buyer and offer from the existing order when opening a conversation", async () => {
  const { service, open, task, scope } = workspaceOrder();
  await expect(service.openWorkspaceOrder(scope)).resolves.toEqual(task);
  expect(open).toHaveBeenCalledWith(
    task.customerId,
    {
      operation: "open-cart-discussion",
      storeId: task.storeId,
      orderId: task.orderId,
      productId: task.productId,
      offerId: task.offerId,
      operationKey: expect.any(String),
    },
    undefined,
    scope.actorId,
  );
});

it("opens a closed offer only for the order that already has the exact saved offer", async () => {
  const customerId = randomUUID();
  const productId = randomUUID();
  const storeId = randomUUID();
  const offerId = randomUUID();
  const orderId = randomUUID();
  const task = {
    id: randomUUID(),
    customerId,
    orderId,
    storeId,
    productId,
    offerId,
  };
  const startServiceDiscussion = jest.fn();
  const product = { id: productId, kind: "service", type: "one_off" };
  const offer = {
    id: offerId,
    productId,
    storeId,
    variant: "default",
    settings: {
      standalone: true,
      closedForNewOrders: true,
      workPaymentMode: "fixed-result" as const,
    },
  };
  const lines = jest
    .fn()
    .mockResolvedValue([{ productId, offerId, quantity: 1 }]);
  const service = new Service({
    findById: jest
      .fn()
      .mockResolvedValue({ id: customerId, variant: "default" }),
    repository: { withSubjectLock: jest.fn(async (_, callback) => callback()) },
    module: {
      subjectsToEcommerceModuleOrders: {
        find: jest.fn().mockResolvedValue([{ subjectId: customerId }]),
      },
    },
    modules: {
      ecommerce: {
        product: { findById: jest.fn().mockResolvedValue(product) },
        storesToProducts: {
          offersForProduct: jest.fn().mockResolvedValue([offer]),
          workPricing: jest.fn().mockResolvedValue({
            mode: "fixed-result",
            currencyId: "rub",
            price: "500",
          }),
        },
        ordersToProducts: { findSelection: lines },
        storesToOrders: { find: jest.fn().mockResolvedValue([{ storeId }]) },
        order: {
          lockForLifecycle: jest.fn(),
          findById: jest
            .fn()
            .mockResolvedValue({ id: orderId, type: "cart", status: "new" }),
          work: {
            findByOrder: jest.fn().mockResolvedValue({
              kind: "individual-service",
              taskId: task.id,
              customerId,
              storeId,
            }),
            startServiceDiscussion,
          },
          ordersToBillingModulePaymentIntents: {
            findSelection: jest.fn().mockResolvedValue([]),
          },
        },
      },
      crm: {
        task: {
          find: jest
            .fn()
            .mockResolvedValueOnce([task])
            .mockResolvedValueOnce([])
            .mockResolvedValue([task]),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const view = jest.spyOn(service, "view").mockResolvedValue({
    taskId: task.id,
    orderId,
  } as Awaited<ReturnType<Service["view"]>>);
  const command = {
    operation: "open-cart-discussion" as const,
    productId,
    orderId,
    storeId,
    offerId,
    operationKey: randomUUID(),
  };
  await expect(service.execute(customerId, command)).resolves.toMatchObject({
    taskId: task.id,
    orderId,
  });
  lines.mockResolvedValueOnce([
    { productId, offerId: randomUUID(), quantity: 1 },
  ]);
  await expect(service.execute(customerId, command)).rejects.toThrow(
    "saved store offer changed",
  );
  expect(view).toHaveBeenCalledTimes(1);
  expect(startServiceDiscussion).toHaveBeenCalledTimes(1);
});

it("returns an already linked task and rejects orders outside the store or manager scope", async () => {
  const { service, open, task, scope, findTasks, findsStores } =
    workspaceOrder();
  findTasks.mockResolvedValueOnce([task]);
  await expect(service.openWorkspaceOrder(scope)).resolves.toEqual(task);
  await expect(
    service.openWorkspaceOrder({ ...scope, canManageTasks: false }),
  ).rejects.toThrow("Order task is unavailable");
  findsStores.mockResolvedValueOnce([{ storeId: "different-store" }]);
  await expect(service.openWorkspaceOrder(scope)).rejects.toThrow(
    "Order is unavailable in this store",
  );
  expect(open).not.toHaveBeenCalled();
});

it("accepts buyer handoffs only while a store manager can take an AI-owned task", async () => {
  const task = {
    id: "task",
    storeId: "store",
    customerId: "buyer",
    status: "active",
    assigneeKind: "ai" as "ai" | "human" | null,
    revision: 7,
  };
  const activity = jest.fn();
  const byOperation = jest.fn();
  const hasHandoffManager = jest.fn().mockResolvedValue(false);
  const service = new Service({
    crmWorkspace: { hasHandoffManager },
    repository: {
      withSubjectLock: async (_scope: unknown, callback: () => unknown) =>
        callback(),
    },
    modules: {
      crm: {
        task: {
          withTask: async (
            _scope: unknown,
            callback: (row: typeof task) => unknown,
          ) => callback(task),
          activity,
        },
        tasksToStages: { byOperation },
      },
      social: {
        chatsToCrmModuleTasks: {
          channels: jest
            .fn()
            .mockResolvedValue([
              { threadId: "thread", chatId: "chat", crmModuleTaskId: task.id },
            ]),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const view = jest
    .spyOn(service, "view")
    .mockResolvedValue({} as Awaited<ReturnType<typeof service.view>>);
  const click = (
    _customerId: string,
    command: {
      storeId: string;
      taskId: string;
      operationKey: string;
      operation: "handoff";
    },
  ) =>
    service.handleButtonAction(task.customerId, {
      ...command,
      value: "handoff",
      kind: "customer-work",
      channel: "web",
      threadId: "thread",
      chatId: "chat",
      profileId: "profile",
    });
  const command = {
    operation: "handoff" as const,
    storeId: task.storeId,
    taskId: task.id,
    operationKey: "handoff-1",
  };

  await expect(click(task.customerId, command)).rejects.toThrow(
    "No store manager is available in this conversation",
  );
  expect(activity).not.toHaveBeenCalled();
  expect(hasHandoffManager).toHaveBeenCalledWith(task.storeId, task.customerId);

  hasHandoffManager.mockResolvedValue(true);
  await expect(click(task.customerId, command)).resolves.toEqual({});
  expect(activity).toHaveBeenCalledWith(
    expect.objectContaining({
      actorId: task.customerId,
      kind: "customer-handoff-requested",
      taskId: task.id,
    }),
  );

  task.assigneeKind = null;
  byOperation.mockResolvedValueOnce({ kind: "customer-handoff-requested" });
  await expect(click(task.customerId, command)).resolves.toEqual({});
  await expect(
    click(task.customerId, {
      ...command,
      operationKey: "handoff-2",
    }),
  ).rejects.toThrow("No store manager is available");
  expect(activity).toHaveBeenCalledTimes(1);
  expect(view).toHaveBeenCalledTimes(2);

  task.assigneeKind = "human";
  await expect(
    click(task.customerId, {
      ...command,
      operationKey: "handoff-3",
    }),
  ).rejects.toThrow("No store manager is available");

  task.assigneeKind = "ai";
  await expect(
    click(task.customerId, {
      ...command,
      operationKey: "handoff-4",
    }),
  ).resolves.toEqual({});
  expect(activity).toHaveBeenCalledTimes(2);
});

it("compares product references on message replay without rechecking today's price or availability", async () => {
  const storeId = randomUUID();
  const customerId = randomUUID();
  const taskId = randomUUID();
  const messageId = randomUUID();
  const attachedProduct = {
    storeId,
    productId: randomUUID(),
    offerId: randomUUID(),
  };
  const command = {
    operation: "message" as const,
    operationKey: randomUUID(),
    taskId,
    storeId,
    attachedProduct,
    text: "Which size?",
  };
  const wakeMessage = jest.fn();
  const service = new Service({
    wakeMessage,
    repository: { withSubjectLock: async (_, run) => run() },
    modules: {
      crm: {
        task: {
          withTask: async (_, run) => run({ id: taskId, storeId, customerId }),
        },
        tasksToStages: {
          byOperation: async () => ({
            kind: "customer-message",
            detail: { messageId },
          }),
        },
      },
      social: {
        threadsToMessages: { find: async () => [{ messageId }] },
        chatsToCrmModuleTasks: {
          forThread: async () => ({ crmModuleTaskId: taskId }),
          channels: async () => [
            { chatId: randomUUID(), threadId: randomUUID() },
          ],
        },
        message: {
          find: async () => [
            {
              id: messageId,
              description: command.text,
              metadata: {
                attachedProduct: {
                  ...attachedProduct,
                  title: { en: "Original size" },
                  kind: "physical",
                  type: "one_off",
                  slug: "original",
                  sku: "ORIGINAL-M",
                  order: false,
                },
              },
            },
          ],
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  jest
    .spyOn(service, "view")
    .mockResolvedValue({ taskId } as Awaited<ReturnType<Service["view"]>>);
  await expect(service.execute(customerId, command)).resolves.toMatchObject({
    taskId,
  });
  expect(wakeMessage).toHaveBeenCalledWith(messageId);
  for (const changed of [
    undefined,
    { ...attachedProduct, offerId: randomUUID() },
  ]) {
    await expect(
      service.execute(customerId, { ...command, attachedProduct: changed }),
    ).rejects.toThrow("Conflict error");
  }
  expect(wakeMessage).toHaveBeenCalledTimes(1);
});

it("resolves the exact product on each question independently of other cards, revisions and buyers", async () => {
  const storeId = randomUUID();
  const buyer = randomUUID();
  const otherBuyer = randomUUID();
  const assigneeId = randomUUID();
  const tasks = new Map(
    [buyer, otherBuyer].map((customerId) => [
      customerId,
      {
        id: randomUUID(),
        customerId,
        assigneeId,
        assigneeKind: "ai" as const,
        stageId: "consult",
        status: "active",
        storeId,
        revision: 1,
        openingKey: storefrontConsultationPrefix + customerId,
      },
    ]),
  );
  const services = ["a", "b"].map((slug) => ({
    productId: randomUUID(),
    offerId: randomUUID(),
    slug,
    order: slug === "a",
  }));
  const sourceId = randomUUID();
  const consultantId = randomUUID();
  const skillId = randomUUID();
  const sources = jest.fn().mockResolvedValue([]);
  const notes = new Map([buyer, otherBuyer].map((id) => [id, randomUUID()]));
  const chat = {
    id: randomUUID(),
    variant: "customer-work",
    sourceSystemId: "",
  };
  const threadId = randomUUID();
  const members: { profileId: string }[] = [];
  const buyerProfiles = new Map(
    [buyer, otherBuyer].map((id) => [id, randomUUID()]),
  );
  const findProfiles = jest.fn(async ({ params }) =>
    [...buyerProfiles]
      .map(([subjectId, socialModuleProfileId]) => ({
        subjectId,
        socialModuleProfileId,
        variant: "default",
      }))
      .filter((row) =>
        params.filters.and.every(({ column, method, value }) =>
          method === "inArray"
            ? value.includes(row[column])
            : row[column] === value,
        ),
      ),
  );
  let sender = buyer;
  const linkedSkills = jest.fn().mockResolvedValue([
    {
      id: skillId,
      title: "Blog guidance",
      description: "Use the retrieved article link.",
    },
  ]);
  const service = new Service({
    authenticationMe: jest.fn().mockResolvedValue({ authenticated: true }),
    module: {
      subjectsToSocialModuleProfiles: { find: findProfiles },
      identity: { find: async () => [{ id: "telegram-account" }] },
      subjectsToIdentities: {
        find: async ({ params: { filters } }) =>
          filters.and.some(
            ({ column, value }) =>
              column === "identityId" && value === "telegram-account",
          )
            ? [{ subjectId: buyer }]
            : [],
      },
    },
    crmWorkspace: { canParticipateInChat: jest.fn().mockResolvedValue(false) },
    repository: { withSubjectLock: jest.fn(async (_, callback) => callback()) },
    findById: jest.fn(async () => ({ variant: "default" })),
    storefront: {
      catalogForStore: jest.fn(async () => ({ products: services })),
      retailSelection: jest.fn(async ({ productId, offerId }) =>
        services.find(
          (product) =>
            product.productId === productId && product.offerId === offerId,
        ),
      ),
    },
    modules: {
      crm: {
        task: {
          find: jest.fn(async ({ params: { filters } }) =>
            [...tasks.values()].filter((task) =>
              filters.and.every(({ column, value, method }) =>
                method === "inArray"
                  ? value.includes(task[column])
                  : task[column] === value,
              ),
            ),
          ),
          withTask: jest.fn(async ({ taskId }, callback) => {
            const task = [...tasks.values()].find(({ id }) => id === taskId);
            return callback(task);
          }),
          activity: jest.fn(() => {
            throw new Error("Opening a card must not record a stage activity");
          }),
        },
      },
      social: {
        chat: { findById: jest.fn(async () => chat) },
        profilesToChats: { find: jest.fn(async () => members) },
        message: { findById: jest.fn(async () => ({ id: messageId })) },
        profilesToMessages: {
          find: jest.fn(async () => [{ profileId: buyerProfiles.get(sender) }]),
        },
        threadsToMessages: { find: jest.fn(async () => [{ threadId }]) },
        profilesToKnowledgeModuleSources: { findWithScopes: sources },
        profilesToSkills: { linkedSkills },
        skillsToKnowledgeModuleSources: {
          find: jest.fn().mockResolvedValue([]),
        },
      },
      knowledge: {
        source: {
          findSourcesByIds: jest.fn().mockResolvedValue([
            {
              id: sourceId,
              variant: "default",
              contentHash: "blog-revision",
            },
            ...[...notes].map(([id, note]) => ({
              id: note,
              variant: "customer-memory",
              contentHash: "note-version",
              slug: `personal-profile-${buyerProfiles.get(id)}-note`,
            })),
          ]),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const internals = service as unknown as {
    storefrontConsultationContext(
      task: typeof tasks extends Map<string, infer Task> ? Task : never,
      stage: IFunnelStage,
      event: { revision: number; detail: { messageId: string } },
      selection?: { selectedSkillIds: string[] },
    ): ReturnType<Service["contextForRun"]>;
  };
  const earlierMessageId = randomUUID();
  const plainMessageId = randomUUID();
  const messageId = randomUUID();
  const buyerProfileId = buyerProfiles.get(buyer)!;
  const entry = {
    profileId: buyerProfileId,
    message: {
      id: messageId,
      description: "Which service did I select?",
      metadata: {
        attachedProduct: {
          storeId,
          productId: services[1].productId,
          offerId: services[1].offerId,
          title: { en: "As displayed yesterday" },
          slug: "original-b",
          sku: "B-XL",
          kind: "physical",
          type: "one_off",
          configurationKey: "XL",
          description: { en: "Original material" },
          pricingLabel: { en: "19 USD" },
          order: false,
        },
      },
    },
  };
  Object.assign(internals, {
    activeStorefrontConsultation: jest.fn(async (customerId: typeof buyer) =>
      tasks.get(customerId),
    ),
    view: jest.fn(async (_, scope) => scope),
    selection: jest.fn(async ({ productId, offerId }) => ({
      product: { id: productId },
      offer: { id: offerId },
    })),
    replyChannel: jest.fn(async () => ({ chatId: chat.id, threadId })),
    assignedAgentProfile: jest.fn(async () => ({
      id: consultantId,
      description: { ru: "Сотрудник отвечает на вопросы о блоге." },
    })),
    customerProfiles: jest.fn(async () => new Set([buyerProfileId])),
    conversationForRun: jest.fn(async () => [
      {
        ...entry,
        message: {
          ...entry.message,
          id: earlierMessageId,
          metadata: {
            attachedProduct: {
              storeId,
              productId: services[0].productId,
              offerId: services[0].offerId,
              title: { en: "A" },
              slug: "original-a",
              sku: "A-S",
              kind: "physical",
              type: "one_off",
              order: true,
            },
          },
        },
      },
      {
        ...entry,
        message: { ...entry.message, id: plainMessageId, metadata: {} },
      },
      entry,
    ]),
    isParticipantInput: jest.fn(() => true),
    historyForRun: jest.fn(async () => [{ entry, isInput: true }]),
  });
  const choose = (customerId: string, index: number, operationKey: string) =>
    service.openStorefrontConsultation(customerId, {
      storeId,
      operationKey,
      productId: services[index].productId,
      offerId: services[index].offerId,
    });
  const firstKey = randomUUID();
  await choose(buyer, 0, firstKey);
  const first = tasks.get(buyer)!;
  const earlier = first.revision;
  await choose(buyer, 1, randomUUID());
  await choose(otherBuyer, 0, randomUUID());
  await choose(buyer, 0, firstKey);
  expect(first.revision).toBe(earlier);

  const stage: IFunnelStage = {
    id: "consult",
    name: "Consultation",
    instruction: "Help the buyer find a service.",
    output: "chat",
    actions: [],
    defaultAssigneeSubjectId: assigneeId,
  };
  const selected = async (messageId: string) => {
    const { messages } = await internals.storefrontConsultationContext(
      first,
      stage,
      { revision: first.revision, detail: { messageId } },
    );
    return messages
      .map(({ content }) => content)
      .filter((value) => value.startsWith('{"attachedProduct":'))
      .map((value) => JSON.parse(value).attachedProduct.slug)[0];
  };
  await expect(selected(plainMessageId)).resolves.toBeUndefined();
  await expect(selected(earlierMessageId)).resolves.toBe("original-a");
  await expect(selected(messageId)).resolves.toBe("original-b");

  sources
    .mockClear()
    .mockResolvedValue([
      { variant: "default", knowledgeModuleSourceId: sourceId },
    ]);
  const event = { revision: first.revision, detail: { messageId } };
  const context = await internals.storefrontConsultationContext(
    first,
    { ...stage, operations: ["knowledge-search"] },
    event,
    { selectedSkillIds: [skillId] },
  );
  expect(context.productNames).toEqual(["As displayed yesterday / XL"]);
  expect(context.retrievalQuestion).toContain("B-XL");
  expect(context.retrievalQuestion).toContain("Original material");
  expect(context.knowledgeSourceIds).toEqual([sourceId]);
  expect(context.knowledgeCandidateVersions).toEqual([
    { id: sourceId, version: "blog-revision" },
  ]);
  expect(context.sourceVersions).toEqual([]);
  expect(context.attachments).toEqual([]);
  const productPrompt = context.messages.find(({ content }) =>
    content.startsWith('{"attachedProduct":'),
  )!;
  expect(JSON.parse(productPrompt.content)).toEqual({
    attachedProduct: entry.message.metadata.attachedProduct,
  });
  expect(context.catalogMessages).toEqual([]);
  expect(context.messages.map(({ content }) => content).join("\n")).toContain(
    "Use the retrieved article link.",
  );
  expect(context.messages.at(-1)).toEqual({
    role: "user",
    content: entry.message.description,
  });
  expect(sources).toHaveBeenCalledTimes(1);
  expect(sources).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "profileId", method: "eq", value: consultantId }],
      },
    },
  });
  expect(linkedSkills).toHaveBeenCalledWith(consultantId, [skillId]);
  const catalogOnly = await internals.storefrontConsultationContext(
    first,
    stage,
    event,
  );
  expect(catalogOnly.sourceVersions).toEqual([]);
  expect(
    catalogOnly.messages.map(({ content }) => content).join("\n"),
  ).not.toContain("Employee or product reference");
  await expect(
    internals.storefrontConsultationContext(
      first,
      { ...stage, operations: ["request-routing"] },
      event,
    ),
  ).rejects.toThrow("The consultation requires a text-only catalog workflow");
  sources.mockImplementation(async ({ params }) => {
    const profileId = params.filters.and.find(
      ({ column }) => column === "profileId",
    )?.value;
    if (profileId === consultantId) {
      return [{ variant: "default", knowledgeModuleSourceId: sourceId }];
    }
    const identity = [...buyerProfiles].find(
      ([, profile]) => profile === profileId,
    )?.[0];
    return identity
      ? [
          {
            variant: "customer-memory",
            profileId,
            knowledgeModuleSourceId: notes.get(identity),
          },
        ]
      : [];
  });
  const forSender = async (
    customerId: typeof buyer,
    kind = "customer-message",
  ) => {
    sender = customerId;
    entry.profileId = buyerProfiles.get(sender)!;
    members.splice(
      0,
      members.length,
      { profileId: entry.profileId },
      { profileId: consultantId },
    );
    const task = tasks.get(customerId)!;
    const run = {
      revision: task.revision,
      taskId: task.id,
      kind,
      detail: { messageId },
    };
    return internals.storefrontConsultationContext(task, stage, run);
  };
  for (const id of [buyer, otherBuyer]) {
    const own = await forSender(id);
    expect(own.knowledgeSourceIds).toEqual([sourceId, notes.get(id)]);
    expect(own.personalKnowledgeSourceIds).toEqual([notes.get(id)]);
  }
  await forSender(buyer);
  members.push({ profileId: buyerProfiles.get(otherBuyer)! });
  const shared = {
    kind: "customer-message",
    taskId: first.id,
    revision: first.revision,
    detail: { messageId },
  };
  expect(
    (await internals.storefrontConsultationContext(first, stage, shared))
      .personalKnowledgeSourceIds,
  ).toEqual([]);
  members.pop();
  sender = otherBuyer;
  expect(
    (await internals.storefrontConsultationContext(first, stage, shared))
      .personalKnowledgeSourceIds,
  ).toEqual([]);
  expect((await forSender(buyer, "staff-message")).knowledgeSourceIds).toEqual([
    sourceId,
  ]);
  expect((await forSender(buyer, "stage-entry")).knowledgeSourceIds).toEqual([
    sourceId,
  ]);
  chat.variant = "telegram";
  chat.sourceSystemId = "-123";
  expect((await forSender(buyer)).knowledgeSourceIds).toEqual([sourceId]);
  chat.sourceSystemId = "123";
  expect((await forSender(buyer)).knowledgeSourceIds).toEqual([
    sourceId,
    notes.get(buyer),
  ]);
  expect((await forSender(otherBuyer)).knowledgeSourceIds).toEqual([sourceId]);
  services.pop();
  const unavailable = await internals.storefrontConsultationContext(
    first,
    stage,
    event,
  );
  expect(unavailable.hasAttachedProduct).toBe(true);
  expect(unavailable.productNames).toEqual(context.productNames);
  expect(unavailable.retrievalQuestion).toEqual(context.retrievalQuestion);
  expect(unavailable.messages).toContainEqual(productPrompt);
  await forSender(buyer);
  entry.message.metadata.attachedProduct.description.en =
    "Darjeeling tea from the first harvest. ".repeat(700) +
    "Original package: tin.";
  const long = await internals.storefrontConsultationContext(
    first,
    stage,
    event,
  );
  const fitted = fitWorkMessages(
    long.messages,
    6000,
    new Set(),
    new Set(long.catalogMessages),
  );
  const rendered = fitted.map(({ content }) => content).join("\n");
  expect(Buffer.byteLength(rendered)).toBeLessThan(6000);
  expect(rendered).toContain("As displayed yesterday");
  expect(rendered).toContain("19 USD");
  expect(rendered).toContain("Darjeeling tea from the first harvest");
  expect(rendered).toContain(entry.message.description);
  expect(entry.message.metadata.attachedProduct.description.en).toContain(
    "Original package: tin.",
  );
});

it("reuses a cart with the delivery in the approved quote and rejects changed terms", async () => {
  const proposal = {
    storeId: randomUUID(),
    productId: randomUUID(),
    offerId: randomUUID(),
    quantity: 1,
    currencyId: randomUUID(),
    quoteVersion: "approved-with-delivery",
  };
  const orderId = randomUUID();
  const line = {
    id: randomUUID(),
    productId: proposal.productId,
    offerId: proposal.offerId,
    quantity: proposal.quantity,
    quoteVersion: proposal.quoteVersion,
  };
  const delivery = { id: randomUUID(), parentLineId: line.id, quantity: 1 };
  const findByIdCartDetails = jest.fn().mockResolvedValue({
    lines: [delivery, line],
    billingModuleCurrencyId: proposal.currencyId,
  });
  const service = new Service({
    ecommerceModuleFindOpenCartOrderWithProduct: jest
      .fn()
      .mockResolvedValue(orderId),
    modules: { ecommerce: { order: { findByIdCartDetails } } },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  jest.spyOn(service, "availability").mockResolvedValue({
    consultation: true,
    order: false,
  });
  const intake = service as unknown as {
    addProposedOrder: (
      task: { customerId: string },
      selection: typeof proposal,
      serviceProduct: boolean,
    ) => Promise<string>;
  };
  const task = { customerId: randomUUID() };
  await expect(intake.addProposedOrder(task, proposal, false)).resolves.toBe(
    orderId,
  );
  for (const change of [
    { quoteVersion: "different-delivery" },
    { quantity: 2 },
    { currencyId: randomUUID() },
  ]) {
    await expect(
      intake.addProposedOrder(task, { ...proposal, ...change }, false),
    ).rejects.toThrow("different selection for this offer");
  }
  const legacyLine = { ...line, quoteVersion: null };
  findByIdCartDetails.mockResolvedValue({
    lines: [legacyLine, delivery],
    billingModuleCurrencyId: proposal.currencyId,
  });
  await expect(intake.addProposedOrder(task, proposal, false)).rejects.toThrow(
    "different selection for this offer",
  );
  findByIdCartDetails.mockResolvedValue({
    lines: [legacyLine],
    billingModuleCurrencyId: proposal.currencyId,
  });
  await expect(intake.addProposedOrder(task, proposal, false)).resolves.toBe(
    orderId,
  );
});

it.each([true, false])(
  "opens work for a second project using only an open shopping cart (matching draft: %s)",
  async (hasDraft) => {
    const customerId = randomUUID();
    const storeId = randomUUID();
    const productId = randomUUID();
    const offerId = randomUUID();
    const previous = {
      id: randomUUID(),
      orderId: randomUUID(),
      status: "active",
      storeId,
    };
    const next = { id: randomUUID(), orderId: randomUUID(), storeId };
    const consultant = {
      id: randomUUID(),
      openingKey: storefrontConsultationPrefix + randomUUID(),
    };
    const scope = { customerId, storeId, productId, offerId };
    const findCart = jest
      .fn()
      .mockResolvedValue(hasDraft ? next.orderId : null);
    const createConsultationLink = jest.fn();
    const createOrder = jest.fn().mockResolvedValue({ orderId: next.orderId });
    const openTask = jest.fn().mockResolvedValue(next);
    const startServiceDiscussion = jest.fn();
    const service = new Service({
      repository: { withSubjectLock: jest.fn(async (_, run) => run()) },
      findById: jest.fn().mockResolvedValue({ variant: "default" }),
      ecommerceModuleFindOpenCartOrderWithProduct: findCart,
      ecommerceModuleOrderCreate: createOrder,
      modules: {
        ecommerce: {
          storesToProductsToCrmModuleFunnels: {
            resolve: jest.fn().mockResolvedValue({
              id: randomUUID(),
              kind: "individual-service",
              definition: {
                initialStageId: "prepare",
                stages: [{ id: "prepare", name: "Prepare the result" }],
              },
            }),
          },

          order: { work: { register: jest.fn(), startServiceDiscussion } },
        },
        crm: {
          tasksToTasks: { create: createConsultationLink },
          task: {
            find: jest.fn(({ params }) =>
              params.filters.and.some(
                (filter: { column: string }) => filter.column === "status",
              )
                ? [previous]
                : [],
            ),
            list: jest.fn().mockResolvedValue({ items: [] }),
            getFunnel: jest.fn().mockResolvedValue({ kind: "consultation" }),
            open: openTask,
          },
        },
      },
    } as unknown as ConstructorParameters<typeof Service>[0]);
    const convert = jest.fn();
    Object.assign(service, {
      selection: jest.fn().mockResolvedValue({
        workPricing: { mode: "fixed-result", currencyId: "rub", price: "500" },
        product: { id: productId, kind: "service" },
        offer: {
          id: offerId,
          settings: { workPaymentMode: "fixed-result" as const },
        },
      }),
      taskForCustomer: jest.fn().mockResolvedValue(consultant),
      resolveCartDiscussion: jest.fn().mockResolvedValue(null),
      createConversation: jest.fn(),
      assignDefault: jest.fn(),
      view: jest.fn(async (_, { taskId }) => ({
        taskId,
        orderId: taskId === previous.id ? previous.orderId : next.orderId,
        consultationTaskId: consultant.id,
      })),
      convertStorefrontConsultation: convert,
    });
    const view = await service.openStorefrontOrder(customerId, {
      ...scope,
      operation: "add",
      operationKey: randomUUID(),
      selection: { quantity: 1 },
      consultationTaskId: consultant.id,
    });
    expect(findCart).toHaveBeenCalledWith({
      subjectId: customerId,
      productId,
      offerId,
    });
    expect(createOrder).toHaveBeenCalledTimes(hasDraft ? 0 : 1);
    expect(openTask).toHaveBeenCalledWith(
      expect.objectContaining({
        ...scope,
        orderId: next.orderId,
      }),
    );
    expect(view).toMatchObject({ orderId: next.orderId, taskId: next.id });
    expect(createConsultationLink).toHaveBeenCalledWith({
      data: {
        taskId: next.id,
        relatedTaskId: consultant.id,
        variant: "consultation",
      },
    });
    expect(convert).toHaveBeenCalledWith(consultant, next.id, next.orderId);
    expect(startServiceDiscussion).toHaveBeenCalledWith({
      customerId,
      storeId,
      taskId: next.id,
      orderId: next.orderId,
    });
  },
);

it("acknowledges a repeated wake for a message the assigned profile already handled", async () => {
  const f = resumptionFixture();
  f.readInput.mockRestore();
  const profileId = randomUUID();
  const event = {
    ...f.source,
    pending: true,
    assignmentRevision: f.task.assignmentRevision,
  };
  f.findEvent.mockResolvedValue(event);
  const scope = {
    taskId: f.task.id,
    storeId: f.task.storeId,
    eventId: f.message.id,
    messageId: f.message.id,
    assignmentRevision: f.task.assignmentRevision,
    assigneeId: f.task.assigneeId!,
  };
  const lookup = jest.fn().mockResolvedValue([{ variant: "read", profileId }]);
  const internals = f.service as unknown as {
    social: { profilesToMessages: { find: typeof lookup } };
    assignedAgentProfile: () => Promise<object>;
    replyChannel: () => Promise<object>;
  };
  internals.social.profilesToMessages = { find: lookup };
  jest
    .spyOn(internals, "assignedAgentProfile")
    .mockResolvedValue({ id: profileId });
  jest
    .spyOn(internals, "replyChannel")
    .mockResolvedValue({ chatId: randomUUID(), threadId: randomUUID() });
  const ack = jest.spyOn(f.service, "ack").mockResolvedValue(true);
  await expect(f.service.prepareReply(scope)).resolves.toEqual({
    id: f.message.id,
    state: "delivered",
  });
  expect(lookup).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [
          { column: "profileId", method: "eq", value: profileId },
          { column: "messageId", method: "eq", value: event.detail.messageId },
          { column: "variant", method: "eq", value: "read" },
        ],
      },
    },
  });
  expect(ack).not.toHaveBeenCalled();
});
