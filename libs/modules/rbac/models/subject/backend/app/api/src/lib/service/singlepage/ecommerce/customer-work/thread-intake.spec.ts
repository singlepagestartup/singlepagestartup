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
    stageId: "completed",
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
  const savedMessages: { id: string; description: string; variant: string }[] =
    [];
  const savedPlacements: Record<string, string>[] = [];
  const createWorkMessage = async (data: { description: string }) => {
    const message = { ...data, id: randomUUID(), variant: "customer-work" };
    savedMessages.push(message);
    return message;
  };
  const createPlacement = async ({
    data,
  }: {
    data: Record<string, string>;
  }) => {
    savedPlacements.push(data);
  };
  const wake = jest.fn();
  const service = new Service(
    {
      repository: {
        withSubjectLock: jest.fn(async (_, callback) => callback()),
      },
      module: {
        subjectsToSocialModuleProfiles: {
          find: jest.fn().mockResolvedValue([{ variant: "default" }]),
        },
      },
      modules: {
        ecommerce: {
          order: { work: { findByOrder: async () => undefined } },
        },
        crm: {
          task: {
            findById: jest.fn().mockResolvedValue(task),
            withTask: jest.fn(async (_, callback) => callback(task)),
            getFunnel: async () => ({
              definition: { stages: [{ id: task.stageId }] },
            }),
          },
        },
        social: {
          threadsToCrmModuleTasks: {
            forThread: jest
              .fn()
              .mockResolvedValue({ crmModuleTaskId: task.id }),
            channels: async () => [
              { chatId: input.chatId, threadId: input.threadId },
            ],
          },
          profilesToChats: { find: jest.fn().mockResolvedValue([{}]) },
          message: { createWorkMessage, find: async () => savedMessages },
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
    } as unknown as ConstructorParameters<typeof Service>[0],
    wake,
  );

  await expect(service.messageFromThread(input)).rejects.toThrow("read-only");
  expect(savedMessages).toEqual([]);
  expect(savedPlacements).toEqual([]);
  expect(wake).not.toHaveBeenCalled();
});

function resumptionFixture(wake?: (taskId: string) => void) {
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
  const subject = {
    messageDelivery: { scope },
    workspaceRead: { activeAtPublication: atPublication },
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
        threadsToCrmModuleTasks: {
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
  };
  const service = new Service(
    subject as unknown as ConstructorParameters<typeof Service>[0],
    wake,
  );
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
    subject,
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
    offerId: randomUUID(),
    stageId: "fixed",
    customerId: randomUUID(),
    status: "active",
  };
  const input = {
    customerId: task.customerId,
    chatId: randomUUID(),
    threadId: randomUUID(),
    profileId: randomUUID(),
    text: "Check the brief",
    metadata: { provider: { modelId: "gpt-4o" } },
    hasAttachments: false,
  };
  const savedMessages: { id: string; description: string }[] = [];
  const service = new Service({
    repository: { withSubjectLock: jest.fn(async (_, callback) => callback()) },
    module: {
      subjectsToSocialModuleProfiles: {
        find: async () => [{ variant: "default" }],
      },
    },
    modules: {
      ecommerce: {
        storesToProducts: {
          findById: async () => ({ id: task.offerId, storeId: task.storeId }),
          workFunding: async () => ({ currencyId: "usd" }),
        },
      },
      crm: {
        task: {
          findById: async () => task,
          withTask: jest.fn(async (_, callback) => callback(task)),
          getFunnel: jest.fn().mockResolvedValue({
            definition: {
              stages: [
                { id: task.stageId, provider: { modelId: "gpt-6.2-astra" } },
              ],
            },
          }),
        },
      },
      social: {
        threadsToCrmModuleTasks: {
          forThread: async () => ({ crmModuleTaskId: task.id }),
          channels: async () => [
            { chatId: input.chatId, threadId: input.threadId },
          ],
        },
        profilesToChats: { find: async () => [{}] },
        message: {
          createWorkMessage: async (data: { description: string }) => {
            const message = { ...data, id: randomUUID() };
            savedMessages.push(message);
            return message;
          },
          find: async () => savedMessages,
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);

  await expect(service.messageFromThread(input)).rejects.toThrow(
    "This stage has a fixed model",
  );
  expect(savedMessages).toEqual([]);
});

it("resumes a returned assignment under its revision even without customer messages", async () => {
  const f = resumptionFixture();
  f.messages.mockResolvedValue([]);
  await expect(
    f.service.resumeAssignedReply(f.task, "manager"),
  ).resolves.toMatchObject({
    id: f.task.id,
    revision: f.resumed.revision,
    assignmentRevision: f.task.assignmentRevision,
  });
  expect(f.resumeCustomerWork).toHaveBeenCalledWith({
    taskId: f.task.id,
    storeId: f.task.storeId,
    actorId: "manager",
    assigneeId: f.task.assigneeId,
    expectedRevision: f.task.revision,
    expectedAssignmentRevision: f.task.assignmentRevision,
    operationKey: `resume-work:${f.task.assignmentRevision}`,
  });
});

it("selects only the eligible unread Social input using its thread, author and assignment at publication", async () => {
  const f = resumptionFixture();
  const wake = {
    messageId: f.message.id,
    threadId: "thread",
    subjectId: f.task.assigneeId!,
  };
  await expect(f.service.pendingForMessage(wake)).resolves.toEqual({
    eventId: f.message.id,
    messageId: f.message.id,
    taskId: f.task.id,
    storeId: f.task.storeId,
    assigneeId: f.task.assigneeId,
    assignmentRevision: f.task.assignmentRevision,
    capability: "text",
  });
  await expect(
    f.service.pendingForMessage({ ...wake, threadId: "another" }),
  ).resolves.toBeNull();
  await expect(
    f.service.pendingForMessage({ ...wake, subjectId: f.task.customerId }),
  ).resolves.toBeNull();
  f.atPublication.mockResolvedValueOnce(false);
  await expect(f.service.pendingForMessage(wake)).resolves.toBeNull();
  f.readInput.mockResolvedValueOnce({ read: true, profileId: "agent" });
  await expect(f.service.pendingForMessage(wake)).resolves.toBeNull();
  f.scope.mockResolvedValueOnce({ ...(await f.scope()), authors: ["other"] });
  await expect(f.service.pendingForMessage(wake)).resolves.toBeNull();
});

it("waits for the buyer's message when opening or handing back metered ongoing chat", async () => {
  const wake = jest.fn();
  const f = resumptionFixture(wake);
  const task = { ...f.task, orderId: randomUUID() };
  f.funnel.mockResolvedValue({
    definition: {
      stages: [
        { id: task.stageId, ongoingChat: true, output: "chat", actions: [] },
      ],
    },
  });
  f.messages.mockResolvedValue([]);
  await expect(f.service.queueStageEntry(task)).resolves.toBeUndefined();
  await expect(
    f.service.resumeAssignedReply(task, randomUUID()),
  ).resolves.toBeUndefined();
  expect(wake).not.toHaveBeenCalled();
  expect(f.queueStageEntry).not.toHaveBeenCalled();
  expect(f.resumeCustomerWork).not.toHaveBeenCalled();
});

it("starts an assigned order stage without a buyer message", async () => {
  const wake = jest.fn();
  const f = resumptionFixture(wake);
  const task = { ...f.task, orderId: randomUUID() };
  const eventId = randomUUID();
  const actionId = randomUUID();
  const createAction = jest.fn().mockResolvedValue({ id: actionId });
  const linkReplyAction = jest.fn().mockResolvedValue(true);
  const linkThreadAction = jest.fn();
  Object.assign(f.subject, {
    module: {
      subjectsToSocialModuleProfiles: {
        find: async () => [{ socialModuleProfileId: "agent" }],
      },
    },
  });
  Object.assign(f.subject.modules.social, {
    action: { ...f.subject.modules.social.action, create: createAction },
    profile: {
      findById: async () => ({
        id: "agent",
        variant: "artificial-intelligence",
      }),
    },
    profilesToChats: { find: async () => [{ profileId: "agent" }] },
    chatsToActions: { create: jest.fn() },
    threadsToActions: { create: linkThreadAction },
    profilesToActions: { create: jest.fn() },
  });
  Object.assign(f.subject.modules.crm.tasksToStages, { linkReplyAction });
  jest.mocked(f.service.workspaceChannel).mockResolvedValue({
    chatId: "chat",
    threadId: "thread",
  } as Awaited<ReturnType<Service["workspaceChannel"]>>);
  f.messages.mockResolvedValue([]);
  f.queueStageEntry.mockResolvedValue({
    task: { ...task, revision: 11 },
    event: { id: eventId, kind: "stage-entry", detail: {} },
  });
  await expect(f.service.queueStageEntry(task)).resolves.toMatchObject({
    id: task.id,
    orderId: task.orderId,
    revision: 11,
  });
  expect(f.queueStageEntry).toHaveBeenCalledWith(task);
  expect(createAction).toHaveBeenCalledWith({
    data: expect.objectContaining({
      payload: expect.objectContaining({
        runId: `reply:${eventId}`,
        phase: "reply_generation",
        status: "running",
        replySocialProfileId: "agent",
      }),
    }),
  });
  expect(createAction.mock.calls[0][0].data.payload).not.toHaveProperty(
    "triggerMessageId",
  );
  expect(linkThreadAction).toHaveBeenCalledWith({
    data: { threadId: "thread", actionId },
  });
  expect(linkReplyAction).toHaveBeenCalledWith(eventId, actionId);
  expect(wake).toHaveBeenCalledWith(task.id);
  expect(f.resumeCustomerWork).not.toHaveBeenCalled();
});

it("rejects a stale handback after a different stage became current", async () => {
  const f = resumptionFixture();
  f.queue.finishPending.mockImplementation(async (eventId: string) => {
    if (eventId === f.resumed.id) f.resumed.pending = false;
    return true;
  });
  await expect(f.service.listPendingWork()).resolves.toMatchObject([
    { eventId: f.resumed.id },
  ]);
  f.current.mockResolvedValue({ ...f.task, stageId: "other" });
  await expect(f.service.listPendingWork()).resolves.toEqual([]);
  expect(f.resumed.pending).toBe(false);
});

it("resumes a Decision destination by its accepted Social input and rejects a different stage revision", async () => {
  const f = resumptionFixture();
  f.findEvent.mockResolvedValue(null);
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
    kind: "customer-message",
    detail: { messageId: f.message.id },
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
});

it("skips inactive or unfunded tasks and resumes paid revisions only on the matching order", async () => {
  const f = resumptionFixture();
  let savedRevision = f.task.revision;
  f.resumeCustomerWork.mockImplementation(async () => {
    savedRevision += 1;
    return {
      task: { ...f.task, revision: savedRevision },
      event: f.resumed,
    };
  });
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
  expect(savedRevision).toBe(f.task.revision);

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
  const orders = new Map<string, typeof paidOrder>([
    [orderId, { ...paidOrder, taskId: randomUUID() }],
  ]);
  f.findOrderWork.mockImplementation(async (id: string) => orders.get(id));
  await expect(
    f.service.resumeAssignedReply({ ...f.task, orderId }, "manager"),
  ).resolves.toBeUndefined();
  expect(savedRevision).toBe(f.task.revision);
  orders.set(orderId, paidOrder);
  await expect(
    f.service.resumeAssignedReply({ ...f.task, orderId }, "manager"),
  ).resolves.toMatchObject({ id: f.task.id, revision: f.resumed.revision });
  expect(savedRevision).toBe(f.resumed.revision);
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
  const profiles = new Map([
    ["buyer-in-chat", { variant: "default", title: { ru: "Марина Лапина" } }],
    [
      "unrelated-buyer-profile",
      { variant: "default", title: { ru: "Анна Иванова" } },
    ],
    ["store-agent", { variant: "default", title: { ru: "Менеджер" } }],
  ]);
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
        profile: {
          findById: async ({ id }: { id: string }) => profiles.get(id),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  await expect(service.workspaceCustomerName(task, "chat")).resolves.toBe(
    "Марина Лапина",
  );
  members.mockResolvedValueOnce([
    { chatId: "chat", profileId: "buyer-in-chat" },
    { chatId: "chat", profileId: "unrelated-buyer-profile" },
  ]);
  await expect(
    service.workspaceCustomerName(task, "chat"),
  ).resolves.toBeUndefined();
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
  const subject = {
    protectedContent: {
      personalRoleId: async (id: string) => `role-${id}`,
      issueRecordPermissions: jest.fn(),
    },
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
  };
  const service = new Service(
    subject as unknown as ConstructorParameters<typeof Service>[0],
  );
  const ensure = jest
    .spyOn(service, "ensureAssignedAgentInThread")
    .mockResolvedValue(undefined);
  return {
    service,
    subject,
    task,
    assigned,
    stage,
    assignment,
    events,
    grants,
    ensure,
  };
}

it("uses the configured skill stage's agent after the automatic assistant assignment", async () => {
  const { subject, task, assigned, stage, assignment } = assignmentFixture();
  const profile = {
    id: "stage-agent-profile",
    variant: "artificial-intelligence",
  };
  const memberships = [{ chatId: "chat", profileId: "assistant-profile" }];
  const service = new Service({
    ...subject,
    module: {
      ...subject.module,
      subjectsToSocialModuleProfiles: {
        find: async () => [
          { socialModuleProfileId: profile.id, variant: "default" },
        ],
      },
    },
    modules: {
      ...subject.modules,
      social: {
        threadsToCrmModuleTasks: {
          channels: async () => [{ chatId: "chat", threadId: "thread" }],
        },
        profile: {
          findById: async ({ id }: { id: string }) =>
            id === profile.id ? profile : undefined,
        },
        profilesToChats: {
          find: async () => memberships,
          create: async ({ data }: { data: (typeof memberships)[number] }) => {
            memberships.push(data);
            return data;
          },
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  let notified = false;
  const savedAssignments: {
    request: unknown;
    actorKind: string;
    notified: boolean;
  }[] = [];
  assignment.mockImplementation(async (request: unknown, actorKind: string) => {
    savedAssignments.push({ request, actorKind, notified });
    return assigned;
  });
  const notify = async () => {
    await Promise.resolve();
    notified = true;
  };
  await expect(
    service.assignStageEmployee(task, stage, notify),
  ).resolves.toEqual(assigned);
  expect(savedAssignments).toEqual([
    {
      request: expect.objectContaining({
        expectedRevision: task.revision,
        assigneeId: stage.defaultAssigneeSubjectId,
        assigneeKind: "ai",
      }),
      actorKind: "system",
      notified: true,
    },
  ]);
  expect(memberships).toContainEqual({ chatId: "chat", profileId: profile.id });
});

it("uses the configured stage agent when the stage has no selected skills", async () => {
  const { subject, task, assigned, stage, assignment } = assignmentFixture();
  const profile = {
    id: "stage-agent-profile",
    variant: "artificial-intelligence",
  };
  const memberships: { chatId: string; profileId: string }[] = [];
  const service = new Service({
    ...subject,
    module: {
      ...subject.module,
      subjectsToSocialModuleProfiles: {
        find: async () => [
          { socialModuleProfileId: profile.id, variant: "default" },
        ],
      },
    },
    modules: {
      ...subject.modules,
      social: {
        threadsToCrmModuleTasks: {
          channels: async () => [{ chatId: "chat", threadId: "thread" }],
        },
        profile: { findById: async () => profile },
        profilesToChats: {
          find: async () => memberships,
          create: async ({ data }: { data: (typeof memberships)[number] }) => {
            memberships.push(data);
            return data;
          },
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  assignment.mockImplementation(async ({ assigneeId, assigneeKind }) => ({
    ...assigned,
    assigneeId,
    assigneeKind,
  }));

  await expect(
    service.assignStageEmployee(task, { ...stage, skillIds: [] }),
  ).resolves.toEqual(assigned);
  expect(memberships).toContainEqual({ chatId: "chat", profileId: profile.id });
});

it("preserves manual assignments, human takeover and an agent outside the store", async () => {
  const { service, task, assigned, stage, assignment, events, grants } =
    assignmentFixture();
  const human = { ...task, assigneeKind: "human" as const };
  let savedTask: typeof task = { ...human };
  assignment.mockImplementation(async ({ assigneeId, assigneeKind }) => {
    savedTask = { ...assigned, assigneeId, assigneeKind };
    return savedTask;
  });
  grants.mockResolvedValue([]);
  events.mockResolvedValueOnce([
    { actorId: "manager", actorKind: "manager", operationKey: "takeover" },
  ]);
  await expect(service.assignStageEmployee(human, stage)).resolves.toEqual(
    human,
  );
  expect(savedTask).toEqual(human);

  savedTask = { ...task };
  events.mockResolvedValueOnce([
    { actorId: "manager", actorKind: "manager", operationKey: "manual" },
  ]);
  await expect(service.assignStageEmployee(task, stage)).resolves.toEqual(task);
  expect(savedTask).toEqual(task);

  await expect(service.assignStageEmployee(task, stage)).rejects.toThrow(
    "no longer available",
  );
  expect(savedTask).toEqual(task);
});

it("assigns the new stage employee when a legacy task enters without an assignee", async () => {
  const { service, task, assigned, stage, events, assignment } =
    assignmentFixture();
  const legacy = { ...task, assigneeId: null, assigneeKind: null };
  let savedTask: typeof task = legacy;
  let savedActorKind: string | undefined;
  events.mockResolvedValue([]);
  assignment.mockImplementation(
    async ({ assigneeId, assigneeKind }, actorKind) => {
      savedTask = { ...assigned, assigneeId, assigneeKind };
      savedActorKind = actorKind;
      return savedTask;
    },
  );
  await expect(service.assignStageEmployee(legacy, stage)).resolves.toEqual(
    assigned,
  );
  expect(savedTask).toEqual(assigned);
  expect(savedActorKind).toBe("system");
});

it("assigns the selected destination's employee during an administrative migration", async () => {
  const { subject, task, stage, assigned, assignment, events } =
    assignmentFixture();
  events.mockResolvedValue([]);
  const previous = {
    ...task,
    assigneeKind: "human" as const,
    assigneeId: "manual-assignee",
    assignmentExpiresAt: new Date(0),
  };
  const profile = {
    id: "destination-profile",
    variant: "artificial-intelligence",
  };
  const memberships = [{ chatId: "chat", profileId: "manual-profile" }];
  const service = new Service({
    ...subject,
    module: {
      ...subject.module,
      subjectsToSocialModuleProfiles: {
        find: async () => [
          { socialModuleProfileId: profile.id, variant: "default" },
        ],
      },
    },
    modules: {
      ...subject.modules,
      social: {
        threadsToCrmModuleTasks: {
          channels: async () => [{ chatId: "chat", threadId: "thread" }],
        },
        profile: { findById: async () => profile },
        profilesToChats: {
          find: async () => memberships,
          create: async ({ data }: { data: (typeof memberships)[number] }) => {
            memberships.push(data);
            return data;
          },
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const savedAssignments: {
    expectedRevision: number;
    assigneeId: string;
    actorKind: string;
  }[] = [];
  assignment.mockImplementation(
    async ({ assigneeId, assigneeKind, expectedRevision }, actorKind) => {
      savedAssignments.push({ assigneeId, expectedRevision, actorKind });
      return { ...assigned, assigneeId, assigneeKind };
    },
  );
  await expect(
    service.assignStageEmployee(previous, stage, undefined, "migration"),
  ).resolves.toEqual(assigned);
  expect(savedAssignments).toEqual([
    {
      assigneeId: stage.defaultAssigneeSubjectId,
      expectedRevision: previous.revision,
      actorKind: "system",
    },
  ]);
  expect(memberships).toContainEqual({ chatId: "chat", profileId: profile.id });
});

it("keeps a requested handoff unassigned when a buyer sends another message", async () => {
  const { subject, task, assigned, stage, events, assignment } =
    assignmentFixture();
  const pending = {
    ...task,
    assigneeId: null,
    assigneeKind: null,
    assignmentRevision: 3,
  };
  events.mockResolvedValue([
    {
      taskId: task.id,
      kind: "customer-handoff-requested",
      assignmentRevision: pending.assignmentRevision,
    },
  ]);
  const savedAssignments: unknown[] = [];
  assignment.mockImplementation(async (request: unknown) => {
    savedAssignments.push(request);
    return assigned;
  });
  const profile = {
    id: "stage-agent-profile",
    variant: "artificial-intelligence",
  };
  const memberships = [{ chatId: "chat", profileId: "buyer-profile" }];
  const service = new Service({
    ...subject,
    module: {
      ...subject.module,
      subjectsToSocialModuleProfiles: {
        find: async () => [
          { socialModuleProfileId: profile.id, variant: "default" },
        ],
      },
    },
    modules: {
      ...subject.modules,
      social: {
        threadsToCrmModuleTasks: {
          channels: async () => [{ chatId: "chat", threadId: "thread" }],
        },
        profile: { findById: async () => profile },
        profilesToChats: {
          find: async () => memberships,
          create: async ({ data }: { data: (typeof memberships)[number] }) => {
            memberships.push(data);
            return data;
          },
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  await expect(
    service.assignStageEmployee(pending, stage, undefined, false),
  ).resolves.toMatchObject({
    assigneeId: null,
    assigneeKind: null,
    assignmentRevision: 3,
  });
  expect(savedAssignments).toEqual([]);
  expect(memberships).toEqual([{ chatId: "chat", profileId: "buyer-profile" }]);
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
  const { task, scope, findTasks, findsStores, findOwners } = workspaceOrder();
  const { customerId, productId, offerId, storeId, orderId } = task;
  const funnel = {
    id: "funnel",
    kind: "individual-service",
    revision: 1,
    definition: {
      stages: [{ id: "prepare", defaultAssigneeSubjectId: "agent" }],
    },
  };
  const savedTasks: (typeof task & {
    actorId: string;
    operationKey: string;
  })[] = [];
  const service = new Service({
    protectedContent: {
      personalRoleId: async (id: string) => `role-${id}`,
      issueRecordPermissions: jest.fn(),
    },
    findById: async () => ({ id: customerId, variant: "default" }),
    repository: { withSubjectLock: jest.fn(async (_, run) => run()) },
    providerConnections: { activeAgentConnection: jest.fn() },
    chatOwnership: { create: async () => ({ id: "chat" }) },
    module: {
      subjectsToEcommerceModuleOrders: { find: findOwners },
      subjectsToEcommerceModuleStores: {
        get findWithCustomers() {
          return this.find;
        },
        find: async () => [],
      },
      subjectsToSocialModuleProfiles: {
        find: async () => [{ socialModuleProfileId: "buyer-profile" }],
      },
    },
    modules: {
      ecommerce: {
        order: {
          findById: async () => ({ id: orderId, type: "cart", status: "new" }),
          lockForLifecycle: jest.fn(),
          ordersToBillingModulePaymentIntents: {
            findSelection: async () => [],
          },
          work: {
            findByOrder: async () => undefined,
            register: jest.fn(),
            startServiceDiscussion: jest.fn(),
          },
        },
        storesToOrders: { find: findsStores },
        ordersToProducts: {
          findSelection: async () => [{ productId, offerId, quantity: 1 }],
        },
        product: {
          findById: async () => ({
            id: productId,
            kind: "service",
            type: "one_off",
            adminTitle: "Service",
          }),
        },
        storesToProducts: {
          offersForProduct: async () => [
            {
              id: offerId,
              productId,
              storeId,
              variant: "default",
              settings: { standalone: true, workPaymentMode: "fixed-result" },
            },
          ],
          workPricing: async () => ({
            mode: "fixed-result",
            currencyId: "rub",
            price: "500",
          }),
        },
        storesToProductsToCrmModuleFunnels: { resolve: async () => funnel },
      },
      crm: {
        task: {
          find: findTasks,
          get: async ({ taskId }: { taskId: string }) =>
            savedTasks.find(({ id }) => id === taskId),
          getFunnel: async () => funnel,
          open: async (data: Omit<(typeof savedTasks)[number], "id">) => {
            const created = {
              ...data,
              id: task.id,
              assigneeId: "agent",
              assigneeKind: "ai",
            };
            savedTasks.push(created);
            return created;
          },
        },
      },
      social: {
        profile: { findById: async () => ({ id: "buyer-profile" }) },
        profilesToChats: { create: jest.fn() },
        thread: { create: async () => ({ id: "thread" }) },
        chatsToThreads: { create: jest.fn() },
        threadsToCrmModuleTasks: { create: jest.fn() },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  jest
    .spyOn(service, "ensureAssignedAgentInThread")
    .mockResolvedValue(undefined);
  jest.spyOn(service, "queueStageEntry").mockResolvedValue(undefined);
  jest
    .spyOn(service, "view")
    .mockImplementation(
      async (_, { taskId }) =>
        ({ taskId }) as Awaited<ReturnType<Service["view"]>>,
    );

  await expect(service.openWorkspaceOrder(scope)).resolves.toMatchObject(task);
  expect(savedTasks).toEqual([
    expect.objectContaining({
      ...task,
      actorId: scope.actorId,
      operationKey: expect.any(String),
    }),
  ]);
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
  const startedDiscussions: {
    orderId: string;
    taskId: string;
    storeId: string;
    customerId: string;
  }[] = [];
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
            startServiceDiscussion: async (
              discussion: (typeof startedDiscussions)[number],
            ) => {
              startedDiscussions.push(discussion);
            },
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
  jest.spyOn(service, "view").mockResolvedValue({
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
  expect(startedDiscussions).toEqual([
    { orderId, taskId: task.id, storeId, customerId },
  ]);
  lines.mockResolvedValueOnce([
    { productId, offerId: randomUUID(), quantity: 1 },
  ]);
  await expect(service.execute(customerId, command)).rejects.toThrow(
    "saved store offer changed",
  );
  expect(startedDiscussions).toEqual([
    { orderId, taskId: task.id, storeId, customerId },
  ]);
});

it("returns an already linked task and rejects orders outside the store or manager scope", async () => {
  const { service, task, scope, findTasks, findsStores } = workspaceOrder();
  const linkedTask = {
    ...task,
    id: "linked-task",
    assigneeId: scope.actorId,
    assigneeKind: "human",
  };
  const aiTask = { ...linkedTask, assigneeKind: "ai" };
  const assigneeScope = { ...scope, canManageTasks: false };
  findTasks.mockResolvedValue([aiTask]);
  await expect(service.openWorkspaceOrder(scope)).resolves.toEqual(aiTask);
  await expect(service.openWorkspaceOrder(assigneeScope)).rejects.toThrow(
    "Order task is unavailable",
  );
  findTasks.mockResolvedValue([linkedTask]);
  await expect(service.openWorkspaceOrder(assigneeScope)).resolves.toEqual(
    linkedTask,
  );
  await expect(
    service.openWorkspaceOrder({ ...assigneeScope, actorId: "other-staff" }),
  ).rejects.toThrow("Order task is unavailable");
  findTasks.mockResolvedValueOnce([]);
  await expect(service.openWorkspaceOrder(assigneeScope)).rejects.toThrow(
    "Order task is unavailable",
  );
  findsStores.mockResolvedValueOnce([{ storeId: "different-store" }]);
  await expect(service.openWorkspaceOrder(scope)).rejects.toThrow(
    "Order is unavailable in this store",
  );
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
  const savedActivities: {
    taskId: string;
    operationKey: string;
    actorId: string;
    kind: string;
  }[] = [];
  let managerAvailable = false;
  const service = new Service({
    protectedContent: { hasGrant: jest.fn().mockResolvedValue(true) },
    taskChat: {
      hasHandoffManager: async (storeId: string, customerId: string) =>
        managerAvailable &&
        storeId === task.storeId &&
        customerId === task.customerId,
    },
    module: { subjectsToSocialModuleProfiles: { find: async () => [] } },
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
          get: async () => task,
          getFunnel: async () => ({ definition: { stages: [] } }),
          openingSubjectId: async () => task.customerId,
          activity: async (event: (typeof savedActivities)[number]) => {
            savedActivities.push(event);
          },
        },
        tasksToStages: {
          byOperation: async (taskId: string, operationKey: string) =>
            savedActivities.find(
              (event) =>
                event.taskId === taskId && event.operationKey === operationKey,
            ),
        },
        tasksToTasks: { find: async () => [] },
      },
      social: {
        threadsToMessages: { find: async () => [] },
        threadsToCrmModuleTasks: {
          channels: jest
            .fn()
            .mockResolvedValue([
              { threadId: "thread", chatId: "chat", crmModuleTaskId: task.id },
            ]),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const click = (
    customerId: string,
    command: {
      storeId: string;
      taskId: string;
      operationKey: string;
      operation: "handoff";
    },
  ) =>
    service.handleButtonAction(customerId, {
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
  const conversation = {
    storeId: task.storeId,
    taskId: task.id,
    chatId: "chat",
    threadId: "thread",
  };

  await expect(click(task.customerId, command)).rejects.toThrow(
    "No store manager is available in this conversation",
  );
  expect(savedActivities).toEqual([]);

  managerAvailable = true;
  await expect(click(task.customerId, command)).resolves.toMatchObject(
    conversation,
  );
  expect(savedActivities).toEqual([
    expect.objectContaining({
      actorId: task.customerId,
      kind: "customer-handoff-requested",
      taskId: task.id,
    }),
  ]);

  task.assigneeKind = null;
  await expect(click(task.customerId, command)).resolves.toMatchObject({
    ...conversation,
    assignment: "unassigned",
    canRequestManager: false,
  });
  expect(savedActivities).toHaveLength(1);
  await expect(
    click(task.customerId, {
      ...command,
      operationKey: "handoff-2",
    }),
  ).rejects.toThrow("No store manager is available");
  expect(savedActivities).toHaveLength(1);

  task.assigneeKind = "human";
  await expect(
    click(task.customerId, {
      ...command,
      operationKey: "handoff-3",
    }),
  ).rejects.toThrow("No store manager is available");
  expect(savedActivities).toHaveLength(1);

  task.assigneeKind = "ai";
  await expect(
    click(task.customerId, {
      ...command,
      operationKey: "handoff-4",
    }),
  ).resolves.toMatchObject(conversation);
  expect(savedActivities).toHaveLength(2);
});

it("compares product references on message replay without rechecking today's price or availability", async () => {
  const storeId = randomUUID();
  const customerId = randomUUID();
  const taskId = randomUUID();
  const messageId = randomUUID();
  const profileId = randomUUID();
  const channel = { chatId: randomUUID(), threadId: randomUUID() };
  const task = {
    id: taskId,
    storeId,
    customerId,
    status: "active",
    openingKey: storefrontConsultationPrefix + customerId,
  };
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
  const snapshot = {
    ...attachedProduct,
    title: { en: "Original size" },
    kind: "physical",
    type: "one_off",
    slug: "original",
    sku: "ORIGINAL-M",
    pricingLabel: { en: "19 USD" },
    order: false,
  };
  const savedMessage = {
    id: messageId,
    variant: "customer-work",
    description: command.text,
    metadata: { attachedProduct: snapshot },
  };
  const snapshotForAttachment = jest.fn().mockResolvedValue({
    ...snapshot,
    pricingLabel: { en: "29 USD" },
  });
  const wakeMessage = jest.fn();
  const service = new Service({
    protectedContent: { hasGrant: jest.fn().mockResolvedValue(true) },
    wakeMessage,
    storefront: { snapshotForAttachment },
    module: {
      subjectsToSocialModuleProfiles: {
        find: async () => [
          { variant: "default", socialModuleProfileId: profileId },
        ],
      },
    },
    repository: { withSubjectLock: async (_, run) => run() },
    modules: {
      crm: {
        task: {
          withTask: async (_, run) => run(task),
          get: async () => task,
          getFunnel: async () => ({
            kind: "consultation",
            definition: { stages: [] },
          }),
          openingSubjectId: async () => customerId,
        },
        tasksToTasks: { find: async () => [] },
      },
      social: {
        threadsToMessages: { find: async () => [{ messageId }] },
        threadsToCrmModuleTasks: {
          forThread: async () => ({ crmModuleTaskId: taskId }),
          channels: async () => [channel],
        },
        message: {
          find: async () => [structuredClone(savedMessage)],
          findById: async () => structuredClone(savedMessage),
        },
        profilesToMessages: { find: async () => [{ profileId }] },
        profile: { findById: async () => ({ id: profileId }) },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const expectedView = {
    taskId,
    ...channel,
    messages: [
      {
        id: messageId,
        author: "Вы",
        kind: "customer",
        body: command.text,
        attachedProduct: snapshot,
      },
    ],
  };
  await expect(service.execute(customerId, command)).resolves.toMatchObject(
    expectedView,
  );
  snapshotForAttachment.mockResolvedValue(undefined);
  await expect(service.execute(customerId, command)).resolves.toMatchObject(
    expectedView,
  );
  for (const changed of [
    undefined,
    { ...attachedProduct, offerId: randomUUID() },
  ]) {
    await expect(
      service.execute(customerId, { ...command, attachedProduct: changed }),
    ).rejects.toThrow("Conflict error");
  }
  expect(wakeMessage.mock.calls).toEqual([[messageId], [messageId]]);
});

it("resolves the exact product on each question independently of other cards, revisions and buyers", async () => {
  const storeId = randomUUID();
  const buyer = randomUUID();
  const otherBuyer = randomUUID();
  const assigneeId = randomUUID();
  const publicationId = randomUUID();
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
        assignmentRevision: 1,
        publicationId,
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
  const stage: IFunnelStage = {
    id: "consult",
    name: "Consultation",
    instruction: "Help the buyer find a service.",
    output: "chat",
    actions: [],
    defaultAssigneeSubjectId: assigneeId,
  };
  let currentStage = stage;
  const chat = {
    id: randomUUID(),
    variant: "customer-work",
    sourceSystemId: "",
  };
  const channels = new Map(
    [...tasks.values()].map((task) => [
      task.id,
      {
        chatId: task.customerId === buyer ? chat.id : randomUUID(),
        threadId: randomUUID(),
      },
    ]),
  );
  const buyerProfiles = new Map(
    [buyer, otherBuyer].map((id) => [id, randomUUID()]),
  );
  const members = new Map(
    [...tasks.values()].map((task) => [
      channels.get(task.id)!.chatId,
      [
        { profileId: buyerProfiles.get(task.customerId)! },
        { profileId: consultantId },
      ],
    ]),
  );
  const authors: { messageId: string; profileId: string }[] = [];
  const placements: { messageId: string; threadId: string; createdAt: Date }[] =
    [];
  const savedMessages: {
    id: string;
    variant: string;
    description: string;
    createdAt: Date;
    sourceSystemId?: string;
    metadata?: Record<string, unknown>;
  }[] = [];
  const snapshots = [
    {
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
    {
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
  ] satisfies [object, object];
  const readTask = (taskId: string) =>
    [...tasks.values()].find(({ id }) => id === taskId)!;
  const stageVisit = { id: randomUUID(), variant: "current", revision: 1 };
  let runEvent: Record<string, unknown>;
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
  const linkedSkills = jest.fn(async (profileId: string, ids?: string[]) =>
    profileId === consultantId && ids?.includes(skillId)
      ? [
          {
            id: skillId,
            title: "Blog guidance",
            description: "Use the retrieved article link.",
          },
        ]
      : [],
  );
  const staffAccess = jest.fn().mockResolvedValue(false);
  const service = new Service({
    protectedContent: { hasGrant: jest.fn().mockResolvedValue(true) },
    authenticationMe: jest.fn().mockResolvedValue({ authenticated: true }),
    module: {
      subjectsToSocialModuleProfiles: { find: findProfiles },
      subjectsToEcommerceModuleStores: {
        get findWithCustomers() {
          return this.find;
        },
        find: async () => [{ variant: "crm-agent" }],
      },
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
    taskChat: {
      canParticipateInChat: staffAccess,
      hasHandoffManager: async () => false,
    },
    storeEmployees: {
      employee: async () => ({ id: assigneeId, profileId: consultantId }),
    },
    repository: { withSubjectLock: jest.fn(async (_, callback) => callback()) },
    workspaceRead: {
      recentConsultationMessages: async () => [],
      activeAtPublication: async () => true,
      workConversationHistory: async ({ threadId }) =>
        placements
          .filter((row) => row.threadId === threadId)
          .map((row) => ({
            message: structuredClone(
              savedMessages.find(({ id }) => id === row.messageId),
            ),
            profileId: authors.find(
              ({ messageId }) => messageId === row.messageId,
            )?.profileId,
            linkedAt: row.createdAt,
          })),
    },
    messageDelivery: {
      scope: async (messageId: string) => {
        const placement = placements.find((row) => row.messageId === messageId);
        const taskId = [...channels].find(
          ([, channel]) => channel.threadId === placement?.threadId,
        )?.[0];
        if (!placement || !taskId) return;
        return {
          task: readTask(taskId),
          chatId: channels.get(taskId)!.chatId,
          message: structuredClone(
            savedMessages.find(({ id }) => id === messageId),
          ),
          threadId: placement.threadId,
          publishedAt: placement.createdAt,
          authors: authors
            .filter((row) => row.messageId === messageId)
            .map(({ profileId }) => profileId),
          profiles: new Map<string, string[]>([
            [assigneeId, [consultantId]],
            ...[...buyerProfiles].map(([id, profileId]): [string, string[]] => [
              id,
              [profileId],
            ]),
          ]),
        };
      },
    },
    findById: jest.fn(async () => ({ variant: "default" })),
    wakeMessage: jest.fn(),
    storefront: {
      catalogForStore: jest.fn(async () => ({ products: services })),
      snapshotForAttachment: async ({ offerId }) =>
        services.some((product) => product.offerId === offerId)
          ? structuredClone(
              snapshots.find((product) => product.offerId === offerId),
            )
          : undefined,
      retailSelection: jest.fn(async ({ productId, offerId }) =>
        services.find(
          (product) =>
            product.productId === productId && product.offerId === offerId,
        ),
      ),
    },
    modules: {
      ecommerce: { storesToProducts: { find: async () => [] } },
      crm: {
        task: {
          find: jest.fn(async ({ params: { filters } }) => {
            const task = tasks.get(
              filters.and.find(({ column }) => column === "customerId")?.value,
            );
            const openingKey = filters.and.find(
              ({ column, method }) =>
                column === "openingKey" && method === "eq",
            )?.value;
            return task && (!openingKey || task.openingKey === openingKey)
              ? [task]
              : [];
          }),
          get: async ({ taskId }) => readTask(taskId),
          getWork: async ({ taskId }) => ({
            task: readTask(taskId),
            stage: currentStage,
          }),
          getFunnel: async () => ({
            kind: "consultation",
            definition: { stages: [stage] },
          }),
          openingSubjectId: async (task) => task.customerId,
          withTask: jest.fn(async ({ taskId }, callback) =>
            callback(readTask(taskId)),
          ),
          activity: jest.fn(() => {
            throw new Error("Opening a card must not record a stage activity");
          }),
        },
        tasksToTasks: { find: async () => [] },
        tasksToStages: {
          findByIdEvent: async ({ id }) =>
            id === stageVisit.id
              ? { ...stageVisit, taskId: runEvent.taskId }
              : runEvent,
        },
      },
      social: {
        chat: { findById: jest.fn(async ({ id }) => ({ ...chat, id })) },
        threadsToCrmModuleTasks: {
          channels: async ({ taskId }) => [channels.get(taskId)],
          forThread: async (threadId) => ({
            crmModuleTaskId: [...channels].find(
              ([, channel]) => channel.threadId === threadId,
            )?.[0],
          }),
        },
        profilesToChats: {
          find: async ({ params }) =>
            members.get(
              params.filters.and.find(({ column }) => column === "chatId")
                ?.value,
            ) ?? [],
        },
        profile: {
          findById: async ({ id }) => ({
            id,
            description: { ru: "Сотрудник отвечает на вопросы о блоге." },
          }),
        },
        message: {
          createWorkMessage: async (data) => {
            const message = {
              ...structuredClone(data),
              id: randomUUID(),
              variant: "customer-work",
              createdAt: new Date(),
            };
            savedMessages.push(message);
            return message;
          },
          find: async ({ params }) =>
            savedMessages.filter(
              ({ sourceSystemId }) =>
                sourceSystemId ===
                params.filters.and.find(
                  ({ column }) => column === "sourceSystemId",
                )?.value,
            ),
          findById: async ({ id }) =>
            structuredClone(savedMessages.find((row) => row.id === id)),
        },
        action: { findById: async () => undefined },
        profilesToMessages: {
          create: async ({ data }) => {
            authors.push({ ...data });
          },
          find: async ({ params }) =>
            authors.filter(
              ({ messageId }) =>
                messageId ===
                params.filters.and.find(({ column }) => column === "messageId")
                  ?.value,
            ),
        },
        chatsToMessages: { create: async () => undefined },
        threadsToMessages: {
          append: async ({ data }) => {
            placements.push({ ...data, createdAt: new Date() });
          },
          find: async ({ params }) =>
            placements
              .filter(
                ({ threadId }) =>
                  threadId ===
                  params.filters.and.find(({ column }) => column === "threadId")
                    ?.value,
              )
              .reverse(),
        },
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
  const question = "Which service did I select?";
  const reference = (index: number) => ({
    storeId,
    productId: snapshots[index].productId,
    offerId: snapshots[index].offerId,
  });
  const submit = (
    customerId: typeof buyer,
    index?: number,
    operationKey = randomUUID(),
  ) =>
    service.execute(customerId, {
      operation: "message",
      operationKey,
      taskId: tasks.get(customerId)!.id,
      storeId,
      text: question,
      ...(index !== undefined && { attachedProduct: reference(index) }),
    });
  const send = async (
    customerId: typeof buyer,
    index?: number,
    operationKey = randomUUID(),
  ) => {
    const view = await submit(customerId, index, operationKey);
    const message = view.messages.at(-1)!;
    expect(message).toMatchObject({
      author: "Вы",
      body: question,
      kind: "customer",
    });
    return message;
  };
  const choose = (
    customerId: typeof buyer,
    index: number,
    operationKey: string,
  ) =>
    service.openStorefrontConsultation(customerId, {
      storeId,
      operationKey,
      productId: services[index].productId,
      offerId: services[index].offerId,
    });
  const firstKey = randomUUID();
  const first = tasks.get(buyer)!;
  await expect(choose(buyer, 0, firstKey)).resolves.toMatchObject({
    taskId: first.id,
    ...channels.get(first.id),
  });
  const earlierMessage = await send(buyer, 0);
  const plainMessage = await send(buyer);
  const earlier = first.revision;
  await choose(buyer, 1, randomUUID());
  const questionKey = randomUUID();
  const original = structuredClone(snapshots[1]);
  const productMessage = await send(buyer, 1, questionKey);
  expect(productMessage.attachedProduct).toEqual(original);
  expect(
    savedMessages.find(({ id }) => id === productMessage.id)?.metadata
      ?.attachedProduct,
  ).toEqual(original);
  await choose(otherBuyer, 0, randomUUID());
  const otherMessage = await send(otherBuyer, 0);
  await choose(buyer, 0, firstKey);
  expect(first.revision).toBe(earlier);
  first.revision += 1;
  const messageCount = savedMessages.length;
  snapshots[1] = { ...snapshots[1], pricingLabel: { en: "29 USD" } };
  expect(await send(buyer, 1, questionKey)).toEqual(productMessage);
  await expect(send(buyer, 0, questionKey)).rejects.toThrow("Conflict error");
  expect(savedMessages).toHaveLength(messageCount);
  const messageId = productMessage.id;
  const contextFor = async (
    task: typeof first,
    id: string,
    selectedStage = stage,
    selection?: { selectedSkillIds: string[] },
    kind = "customer-message",
  ) => {
    currentStage = selectedStage;
    const run = {
      taskId: task.id,
      storeId,
      assigneeId,
      assignmentRevision: task.assignmentRevision,
    };
    if (kind !== "stage-entry") {
      return service.contextForRun(
        { ...run, eventId: id, messageId: id },
        selection,
      );
    }
    const eventId = randomUUID();
    runEvent = {
      id: eventId,
      taskId: task.id,
      assignmentRevision: task.assignmentRevision,
      revision: earlier,
      kind,
      pending: true,
      createdAt: new Date(),
      detail: { messageId: id, stageId: stage.id, publicationId },
      causeId: stageVisit.id,
      operationKey: `stage-entry:${stageVisit.id}:${stageVisit.revision}`,
    };
    return service.contextForRun({ ...run, eventId }, selection);
  };
  const selected = async (messageId: string) => {
    const { messages } = await contextFor(first, messageId);
    return messages
      .map(({ content }) => content)
      .filter((value) => value.startsWith('{"attachedProduct":'))
      .map((value) => JSON.parse(value).attachedProduct.slug)[0];
  };
  await expect(selected(plainMessage.id)).resolves.toBeUndefined();
  await expect(selected(earlierMessage.id)).resolves.toBe("original-a");
  await expect(selected(messageId)).resolves.toBe("original-b");
  const earlierPrompt = (
    await contextFor(first, earlierMessage.id)
  ).messages.find(({ content }) => content.startsWith('{"attachedProduct":'))!;
  expect(JSON.parse(earlierPrompt.content)).toEqual({
    attachedProduct: snapshots[0],
    orderReference: `[[storefront-order:${snapshots[0].productId}]]`,
  });

  sources.mockImplementation(async ({ params }) =>
    params.filters.and.find(({ column }) => column === "profileId")?.value ===
    consultantId
      ? [{ variant: "default", knowledgeModuleSourceId: sourceId }]
      : [],
  );
  const context = await contextFor(
    first,
    messageId,
    { ...stage, operations: ["knowledge-search"] },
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
    attachedProduct: original,
  });
  expect(context.catalogMessages).toEqual([]);
  expect(context.messages.map(({ content }) => content).join("\n")).toContain(
    "Use the retrieved article link.",
  );
  expect(context.messages.at(-1)).toEqual({
    role: "user",
    content: question,
  });
  const catalogOnly = await contextFor(first, messageId);
  expect(catalogOnly.sourceVersions).toEqual([]);
  expect(
    catalogOnly.messages.map(({ content }) => content).join("\n"),
  ).not.toContain("Employee or product reference");
  await expect(
    contextFor(first, messageId, { ...stage, operations: ["request-routing"] }),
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
    const task = tasks.get(customerId)!;
    return contextFor(
      task,
      customerId === buyer ? messageId : otherMessage.id,
      stage,
      undefined,
      kind,
    );
  };
  for (const id of [buyer, otherBuyer]) {
    const own = await forSender(id);
    expect(own.knowledgeSourceIds).toEqual([sourceId, notes.get(id)]);
    expect(own.personalKnowledgeSourceIds).toEqual([notes.get(id)]);
  }
  expect((await forSender(otherBuyer)).productNames).toEqual(["A"]);
  const buyerMembers = members.get(chat.id)!;
  buyerMembers.push({ profileId: buyerProfiles.get(otherBuyer)! });
  expect((await forSender(buyer)).personalKnowledgeSourceIds).toEqual([]);
  buyerMembers.pop();
  const author = authors.find((row) => row.messageId === messageId)!;
  author.profileId = buyerProfiles.get(otherBuyer)!;
  await expect(forSender(buyer)).rejects.toThrow(
    "triggering event does not match the task assignment",
  );
  author.profileId = buyerProfiles.get(buyer)!;
  await expect(contextFor(first, otherMessage.id)).rejects.toThrow(
    "triggering event does not match the task assignment",
  );
  const staffMessageId = randomUUID();
  savedMessages.push({
    id: staffMessageId,
    variant: "customer-work",
    description: "Store staff question",
    createdAt: new Date(),
    metadata: { customerWorkStaffSubjectId: assigneeId },
  });
  authors.push({ messageId: staffMessageId, profileId: consultantId });
  placements.push({
    messageId: staffMessageId,
    threadId: channels.get(first.id)!.threadId,
    createdAt: new Date(),
  });
  await expect(
    contextFor(first, staffMessageId, stage, undefined, "staff-message"),
  ).rejects.toThrow("triggering event does not match");
  staffAccess.mockImplementation(
    async (actor, task, chatId) =>
      actor === assigneeId && task.id === first.id && chatId === chat.id,
  );
  expect(
    (await contextFor(first, staffMessageId, stage, undefined, "staff-message"))
      .knowledgeSourceIds,
  ).toEqual([sourceId]);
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
  const countBeforeReplay = savedMessages.length;
  expect((await submit(buyer, 1, questionKey)).messages).toContainEqual(
    productMessage,
  );
  expect(savedMessages).toHaveLength(countBeforeReplay);
  const unavailable = await contextFor(first, messageId);
  expect(unavailable.hasAttachedProduct).toBe(true);
  expect(unavailable.productNames).toEqual(context.productNames);
  expect(unavailable.retrievalQuestion).toEqual(context.retrievalQuestion);
  expect(unavailable.messages).toContainEqual(productPrompt);
  services.push({
    productId: original.productId,
    offerId: original.offerId,
    slug: original.slug,
    order: original.order,
  });
  const longDescription =
    "Darjeeling tea from the first harvest. ".repeat(700) +
    "Original package: tin.";
  snapshots[1] = { ...original, description: { en: longDescription } };
  const longMessage = await send(buyer, 1);
  const long = await contextFor(first, longMessage.id);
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
  expect(rendered).toContain(question);
  expect(longMessage.attachedProduct?.description?.en).toBe(longDescription);
});

it("reuses a cart with the delivery in the approved quote and rejects changed terms", async () => {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    customerId: randomUUID(),
    openingKey: storefrontConsultationPrefix + randomUUID(),
    status: "active",
    stageId: "consultation",
    publicationId: randomUUID(),
    assigneeKind: "ai",
    assigneeId: randomUUID(),
    assignmentRevision: 1,
    revision: 1,
  };
  const event = {
    id: randomUUID(),
    taskId: task.id,
    kind: "customer-message",
    assignmentRevision: task.assignmentRevision,
    detail: { stageId: task.stageId },
  };
  const proposal = {
    id: randomUUID(),
    storeId: task.storeId,
    taskId: task.id,
    eventId: event.id,
    publicationId: task.publicationId,
    stageId: task.stageId,
    assigneeId: task.assigneeId,
    assignmentRevision: task.assignmentRevision,
    productId: randomUUID(),
    offerId: randomUUID(),
    quantity: 1,
    currencyId: randomUUID(),
    title: "Tea",
    currency: "USD",
    amount: "19",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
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
  const offer = {
    id: proposal.offerId,
    productId: proposal.productId,
    storeId: task.storeId,
    variant: "default",
  };
  const stage = { id: task.stageId };
  const channel = { chatId: randomUUID(), threadId: randomUUID() };
  const profileId = randomUUID();
  const prompt = (selection: typeof proposal) => ({
    id: randomUUID(),
    variant: "customer-work",
    description: "Add tea to the cart?",
    workReplyKey: `execution:${selection.id}`,
    metadata: { customerWorkCartProposal: selection },
  });
  let message = prompt(proposal);
  const quote = jest.fn();
  const createOrder = jest.fn().mockResolvedValue({ orderId: randomUUID() });
  const approvals = new Map<
    string,
    { kind: string; detail: { orderId: string } }
  >();
  const service = new Service({
    protectedContent: { hasGrant: jest.fn().mockResolvedValue(true) },
    repository: { withSubjectLock: jest.fn(async (_, run) => run()) },
    taskChat: { hasHandoffManager: async () => false },
    module: {
      subjectsToEcommerceModuleStores: {
        get findWithCustomers() {
          return this.find;
        },
        find: async () => [{ variant: "crm-agent" }],
      },
      subjectsToSocialModuleProfiles: { find: async () => [] },
    },
    ecommerceModuleFindOpenCartOrderWithProduct: jest
      .fn()
      .mockResolvedValue(orderId),
    ecommerceModuleOrderCreate: createOrder,
    modules: {
      ecommerce: {
        order: { findByIdCartDetails },
        product: {
          findById: async () => ({ id: proposal.productId, kind: "physical" }),
        },
        storesToProducts: {
          findById: async () => offer,
          offersForProduct: async () => [offer],
          quote,
        },
        storesToProductsToCrmModuleFunnels: {
          resolve: async ({ kind }: { kind: string }) =>
            kind === "consultation" ? { kind } : null,
        },
      },
      crm: {
        task: {
          get: async () => task,
          getFunnel: async () => ({ definition: { stages: [stage] } }),
          openingSubjectId: async () => task.customerId,
          withWork: async (
            _: unknown,
            run: (context: {
              task: typeof task;
              stage: typeof stage;
            }) => unknown,
          ) => run({ task, stage }),
          activity: async (activity: {
            operationKey: string;
            kind: string;
            orderId: string;
          }) => {
            approvals.set(activity.operationKey, {
              kind: activity.kind,
              detail: { orderId: activity.orderId },
            });
          },
        },
        tasksToStages: {
          findByIdEvent: async () => event,
          byOperation: async (_: string, operationKey: string) =>
            approvals.get(operationKey),
        },
        tasksToTasks: { find: async () => [] },
      },
      social: {
        threadsToCrmModuleTasks: { channels: async () => [channel] },
        message: {
          findById: async ({ id }: { id: string }) =>
            id === message.id ? message : null,
        },
        threadsToMessages: { find: async () => [{ messageId: message.id }] },
        profilesToMessages: { find: async () => [{ profileId }] },
        profile: { findById: async () => ({ id: profileId }) },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const approve = (change: Partial<typeof proposal> = {}) => {
    const selection = { ...proposal, ...change, id: randomUUID() };
    message = prompt(selection);
    quote.mockResolvedValue({
      storeId: selection.storeId,
      currencyId: selection.currencyId,
      version: selection.quoteVersion,
      amount: selection.amount,
      issues: [],
    });
    return service.handleButtonAction(task.customerId, {
      ...channel,
      kind: "customer-work",
      channel: "web",
      profileId,
      storeId: task.storeId,
      taskId: task.id,
      operationKey: randomUUID(),
      messageId: message.id,
      value: "confirm-cart",
    });
  };
  await expect(approve()).resolves.toMatchObject({ cartProposal: { orderId } });
  for (const change of [
    { quoteVersion: "different-delivery" },
    { quantity: 2 },
    { currencyId: randomUUID() },
  ]) {
    await expect(approve(change)).rejects.toThrow(
      "different selection for this offer",
    );
  }
  const legacyLine = { ...line, quoteVersion: null };
  findByIdCartDetails.mockResolvedValue({
    lines: [legacyLine, delivery],
    billingModuleCurrencyId: proposal.currencyId,
  });
  await expect(approve()).rejects.toThrow("different selection for this offer");
  expect(approvals.size).toBe(1);
  findByIdCartDetails.mockResolvedValue({
    lines: [legacyLine],
    billingModuleCurrencyId: proposal.currencyId,
  });
  await expect(approve()).resolves.toMatchObject({ cartProposal: { orderId } });
  expect(createOrder).not.toHaveBeenCalled();
});

it.each([true, false])(
  "opens work for a second project using only an open shopping cart (matching draft: %s)",
  async (hasDraft) => {
    const customerId = randomUUID();
    const storeId = randomUUID();
    const productId = randomUUID();
    const offerId = randomUUID();
    const scope = { customerId, storeId, productId, offerId };
    const previous = {
      ...scope,
      id: randomUUID(),
      orderId: randomUUID(),
      status: "active",
    };
    const draftOrderId = randomUUID();
    const createdOrderId = randomUUID();
    const next = {
      id: randomUUID(),
      orderId: hasDraft ? draftOrderId : createdOrderId,
      storeId,
    };
    const consultant = {
      id: randomUUID(),
      customerId,
      storeId,
      status: "active",
      stageId: "consultation",
      revision: 1,
      openingKey: storefrontConsultationPrefix + randomUUID(),
    };
    const findCart = jest
      .fn()
      .mockResolvedValue(hasDraft ? draftOrderId : null);
    const links: { taskId: string; relatedTaskId: string; variant: string }[] =
      [];
    const createOrder = jest
      .fn()
      .mockResolvedValue({ orderId: createdOrderId });
    const tasks = [previous];
    const register = jest.fn();
    const transition = jest.fn();
    const startServiceDiscussion = jest.fn();
    const service = new Service({
      repository: { withSubjectLock: jest.fn(async (_, run) => run()) },
      findById: jest.fn().mockResolvedValue({ variant: "default" }),
      ecommerceModuleFindOpenCartOrderWithProduct: findCart,
      ecommerceModuleOrderCreate: createOrder,
      module: {
        subjectsToEcommerceModuleOrders: {
          find: async () => [{ subjectId: customerId }],
        },
      },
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

          ordersToProducts: {
            findSelection: async () => [{ productId, offerId, quantity: 1 }],
          },
          storesToOrders: { find: async () => [{ storeId }] },
          order: {
            lockForLifecycle: jest.fn(),
            findById: async () => ({
              id: draftOrderId,
              type: "cart",
              status: "new",
            }),
            ordersToBillingModulePaymentIntents: {
              findSelection: async () => [],
            },
            work: {
              findByOrder: async () => undefined,
              register,
              startServiceDiscussion,
            },
          },
        },
        crm: {
          tasksToTasks: {
            create: async ({ data }: { data: (typeof links)[number] }) =>
              links.push(data),
          },
          task: {
            find: jest.fn(({ params }) =>
              params.filters.and.some(
                (filter: { column: string }) => filter.column === "status",
              )
                ? [previous]
                : [],
            ),
            list: async ({ orderId }: { orderId?: string }) => ({
              items: tasks.filter(
                (task) => !orderId || task.orderId === orderId,
              ),
            }),
            getFunnel: async () => ({
              kind: "consultation",
              definition: {
                stages: [
                  {
                    id: consultant.stageId,
                    actions: [
                      {
                        id: "convert",
                        actors: ["system"],
                        evidence: ["order-created"],
                        outcome: "completed",
                      },
                    ],
                  },
                ],
              },
            }),
            withTask: async (_, run) => run(consultant),
            transition,
            open: async (
              data: typeof scope & { orderId: typeof next.orderId },
            ) => {
              const task = { ...data, id: next.id, status: "active" };
              tasks.push(task);
              return task;
            },
          },
        },
      },
    } as unknown as ConstructorParameters<typeof Service>[0]);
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
      createConversation: jest.fn(),
      assignDefault: jest.fn(),
      view: jest.fn(async (_, { taskId }) => ({
        taskId,
        orderId: tasks.find((task) => task.id === taskId)?.orderId,
        consultationTaskId: links.find((link) => link.taskId === taskId)
          ?.relatedTaskId,
      })),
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
    expect(tasks).toEqual([
      previous,
      expect.objectContaining({
        ...scope,
        id: next.id,
        orderId: next.orderId,
      }),
    ]);
    expect(view).toMatchObject({
      orderId: next.orderId,
      taskId: next.id,
      consultationTaskId: consultant.id,
    });
    expect(links).toEqual([
      {
        taskId: next.id,
        relatedTaskId: consultant.id,
        variant: "consultation",
      },
    ]);
    expect(transition).toHaveBeenCalledWith(
      expect.objectContaining({
        storeId,
        taskId: consultant.id,
        actionId: "convert",
        evidence: {
          kind: "order-created",
          orderTaskId: next.id,
          orderId: next.orderId,
        },
      }),
    );
    expect(register).toHaveBeenCalledWith({
      customerId,
      storeId,
      taskId: next.id,
      orderId: next.orderId,
      kind: "individual-service",
      offerId,
    });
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
  const profileId = "agent";
  const readMarker = { variant: "read", profileId, messageId: f.message.id };
  const readMarkers: (typeof readMarker)[] = [];
  const readLookup = expect.objectContaining({
    params: {
      filters: {
        and: expect.arrayContaining([
          { column: "profileId", method: "eq", value: profileId },
          { column: "messageId", method: "eq", value: f.message.id },
          { column: "variant", method: "eq", value: "read" },
        ]),
      },
    },
  });
  Object.assign(f.subject, {
    module: {
      subjectsToSocialModuleProfiles: {
        find: async () => [{ socialModuleProfileId: profileId }],
      },
    },
  });
  Object.assign(f.subject.modules.social, {
    threadsToCrmModuleTasks: {
      ...f.subject.modules.social.threadsToCrmModuleTasks,
      channels: async () => [{ chatId: "chat", threadId: "thread" }],
    },
    profilesToChats: { find: async () => [{ profileId }] },
    profile: {
      findById: async () => ({
        id: profileId,
        variant: "artificial-intelligence",
      }),
    },
    profilesToMessages: {
      find: async (request: unknown) =>
        readLookup.asymmetricMatch(request) ? readMarkers : [],
    },
  });
  const scope = {
    taskId: f.task.id,
    storeId: f.task.storeId,
    eventId: f.message.id,
    messageId: f.message.id,
    assignmentRevision: f.task.assignmentRevision,
    assigneeId: f.task.assigneeId!,
  };
  const wake = { messageId: f.message.id };
  await expect(f.service.pendingForMessage(wake)).resolves.toMatchObject(scope);
  readMarkers.push(readMarker);
  await expect(f.service.prepareReply(scope)).resolves.toEqual({
    id: f.message.id,
    state: "delivered",
  });
  await expect(f.service.pendingForMessage(wake)).resolves.toBeNull();
});
