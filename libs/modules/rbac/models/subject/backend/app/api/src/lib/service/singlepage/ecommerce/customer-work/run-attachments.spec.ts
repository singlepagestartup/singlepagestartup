import { randomUUID } from "node:crypto";
import { Service } from ".";

interface IFilter {
  column: string;
  method: string;
  value: string | number | string[];
}

interface IFind {
  params: { filters: { and: IFilter[] }; limit?: number };
}

function fixture() {
  const threadId = randomUUID();
  const buyerProfileId = randomUUID();
  const agentProfileId = randomUUID();
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    orderId: randomUUID() as string | null,
    stageId: "render",
    publicationId: randomUUID(),
    customerId: randomUUID(),
    assigneeKind: "ai",
    assignmentRevision: 2,
    assigneeId: randomUUID(),
  };
  function upload(
    revision: number,
    placement = threadId,
    profileId = buyerProfileId,
    taskId = task.id,
  ) {
    const attachment = {
      id: randomUUID(),
      name: `input-${revision}.png`,
      digest: "a".repeat(64),
      mimeType: "image/png",
    };
    const message = {
      id: randomUUID(),
      variant: "customer-work",
      description: "",
      metadata: {
        customerWorkAttachments: [attachment],
      },
    };
    return {
      attachment,
      message,
      placement,
      profileId,
      event: {
        id: randomUUID(),
        kind: "customer-message",
        taskId,
        actorId: task.customerId,
        revision,
        detail: { messageId: message.id },
      },
    };
  }
  const legacy = upload(11);
  const trigger = upload(12);
  trigger.message.description = "Поменяй заголовок";
  trigger.message.metadata.customerWorkAttachments = [];
  const future = upload(13);
  const history = [legacy, trigger, future];
  const event = {
    id: randomUUID(),
    kind: "customer-work-resumed",
    taskId: task.id,
    revision: 15,
    operationKey: "resume-work:revision",
    assignmentRevision: task.assignmentRevision,
    detail: {
      messageId: trigger.message.id,
      stageId: task.stageId,
      publicationId: task.publicationId,
      assigneeId: task.assigneeId,
    },
  };
  const buyerInputs = [legacy, trigger, future];
  const current = [...buyerInputs];
  const findThreadMessages = jest.fn(async ({ params }: IFind) => {
    const scopedThread = params.filters.and.find(
      ({ column }) => column === "threadId",
    )?.value;
    const ids = params.filters.and.find(
      ({ column }) => column === "messageId",
    )?.value;
    const uploads = Array.isArray(ids)
      ? history.filter(({ message }) => ids.includes(message.id))
      : current;
    return uploads
      .filter(({ placement }) => placement === scopedThread)
      .map(({ event: record, message }) => ({
        messageId: message.id,
        createdAt: new Date(record.revision * 1000),
      }));
  });
  const findEvents = jest.fn(async () => buyerInputs.map(({ event }) => event));
  const metadataByIds = jest.fn();
  const findOrderWork = jest.fn().mockResolvedValue(null);
  const findWorkExecution = jest.fn();
  const getWork = jest.fn().mockResolvedValue({
    task,
    stage: { output: "image", actions: [] },
  });
  const findEvent = jest.fn().mockResolvedValue(event);
  const service = new Service({
    findWorkExecution,
    workspaceRead: {
      workConversationHistory: jest.fn(
        async ({ threadId: target, messageId, through }) => {
          const boundary = messageId
            ? history.find(({ message }) => message.id === messageId)?.event
                .revision
            : through && through.getTime() / 1000;
          if (boundary === undefined) {
            return [];
          }
          return history
            .filter(
              (entry) =>
                entry.placement === target && entry.event.revision <= boundary,
            )
            .map(({ message, profileId, event }) => ({
              message,
              profileId,
              linkedAt: new Date(event.revision * 1000),
            }));
        },
      ),
    },
    authenticationMe: jest.fn().mockResolvedValue({ authenticated: true }),
    module: {
      subjectsToSocialModuleProfiles: {
        find: jest
          .fn()
          .mockResolvedValue([
            { variant: "default", socialModuleProfileId: buyerProfileId },
          ]),
      },
    },
    modules: {
      fileStorage: { file: { privateContent: { metadataByIds } } },
      billing: {
        currency: { find: jest.fn().mockResolvedValue([{ id: "usd" }]) },
      },
      ecommerce: {
        storesToProducts: { find: jest.fn().mockResolvedValue([]) },
        order: {
          work: {
            findByOrder: findOrderWork,
          },
        },
      },
      crm: {
        task: {
          getWork,
          getFunnel: async () => ({
            definition: { stages: [(await getWork()).stage] },
          }),
        },
        tasksToStages: {
          findEvents: findEvents,
          forMessages: jest.fn(async (taskId: string, messageIds: string[]) =>
            buyerInputs
              .filter(
                ({ event, message }) =>
                  event.taskId === taskId && messageIds.includes(message.id),
              )
              .map(({ event }) => event),
          ),
          findByIdEvent: findEvent,
        },
      },
      social: {
        threadsToCrmModuleTasks: {
          channels: jest
            .fn()
            .mockResolvedValue([{ threadId, chatId: randomUUID() }]),
        },
        threadsToMessages: { find: findThreadMessages },
        message: {
          findById: jest.fn(
            async ({ id }) =>
              history.find(({ message }) => message.id === id)?.message,
          ),
        },
        profilesToMessages: {
          find: jest.fn(async ({ params }: IFind) => {
            const id = params.filters.and.find(
              ({ column }) => column === "messageId",
            )?.value;
            const upload = history.find(({ message }) => message.id === id);
            return upload ? [{ profileId: upload.profileId }] : [];
          }),
        },
        profile: { findById: jest.fn().mockResolvedValue(null) },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const internals = service as unknown as {
    storeWorker: () => Promise<boolean>;
    customerProfiles: () => Promise<Set<string>>;
    profileForSubject: () => Promise<null>;
    assignedAgentProfile: () => Promise<{ id: string }>;
    knowledge: { context: () => Promise<{ sourceVersions: [] }> };
  };
  jest.spyOn(internals, "storeWorker").mockResolvedValue(true);
  jest
    .spyOn(internals, "customerProfiles")
    .mockResolvedValue(new Set([buyerProfileId]));
  jest.spyOn(internals, "profileForSubject").mockResolvedValue(null);
  jest
    .spyOn(internals, "assignedAgentProfile")
    .mockResolvedValue({ id: agentProfileId });
  jest.spyOn(internals, "knowledge", "get").mockReturnValue({
    context: jest.fn().mockResolvedValue({ sourceVersions: [] }),
  });

  return {
    service,
    task,
    event,
    threadId,
    legacy,
    trigger,
    future,
    findEvents,
    findThreadMessages,
    findOrderWork,
    findWorkExecution,
    getWork,
    findEvent,
    metadataByIds,
    postPreview(fileId: string) {
      const earlier = upload(10, threadId, agentProfileId);
      Object.assign(earlier.message, {
        workReplyKey: `execution:${randomUUID()}`,
        metadata: {
          orderResultFileId: fileId,
          customerWorkReplyEvent: {
            id: earlier.event.id,
            taskId: task.id,
            revision: 10,
          },
        },
        description: "Here is the draft.",
      });
      history.unshift(earlier);
      current.unshift(earlier);
    },
    input: {
      eventId: event.id,
      taskId: task.id,
      storeId: task.storeId,
      assigneeId: task.assigneeId,
      assignmentRevision: task.assignmentRevision,
    },
  };
}

function stageEntryFixture() {
  const f = fixture();
  const visit = {
    id: randomUUID(),
    taskId: f.task.id,
    variant: "current",
    revision: 13,
  };
  const entry = {
    ...f.event,
    kind: "stage-entry",
    causeId: visit.id,
    revision: 14,
    operationKey: `stage-entry:${visit.id}:${visit.revision}`,
    createdAt: new Date(14_000),
    detail: {
      stageId: f.task.stageId,
      publicationId: f.task.publicationId,
      assigneeId: f.task.assigneeId,
    },
  };
  f.future.event.revision = 15;
  f.getWork.mockResolvedValue({
    task: f.task,
    stage: { operations: ["knowledge-search"], actions: [] },
  });
  f.findOrderWork.mockResolvedValue({
    orderId: f.task.orderId,
    taskId: f.task.id,
    storeId: f.task.storeId,
    customerId: f.task.customerId,
  });
  f.findEvent.mockImplementation(async ({ id }) =>
    id === visit.id ? visit : entry,
  );
  return f;
}

it("offers no knowledge query for a greeting before the buyer sends text", async () => {
  const f = stageEntryFixture();
  f.trigger.message.description = "";
  const context = await f.service.contextForRun(f.input);
  expect(context.stageEntryKnowledgeQuery).toBeUndefined();
});

it("keeps the latest eligible buyer text from the same order for stage entry", async () => {
  const f = stageEntryFixture();
  f.legacy.message.description = "Earlier buyer message.";
  f.trigger.message.description = "The brief is for a catalogue studio.";
  f.future.message.description = "A message sent after stage entry.";

  const context = await f.service.contextForRun(f.input);
  expect(context.messages.at(-1)?.role).toBe("system");
  expect(context.stageEntryKnowledgeQuery).toBe(f.trigger.message.description);

  f.trigger.profileId = randomUUID();
  const afterTransfer = await f.service.contextForRun(f.input);
  expect(afterTransfer.stageEntryKnowledgeQuery).toBe(
    f.legacy.message.description,
  );

  f.findOrderWork.mockResolvedValue({
    orderId: f.task.orderId,
    taskId: randomUUID(),
    storeId: f.task.storeId,
    customerId: f.task.customerId,
  });
  const otherTask = await f.service.contextForRun(f.input);
  expect(otherTask.stageEntryKnowledgeQuery).toBeUndefined();
});

it("continues from the text and attachments that the customer sent before metered work started", async () => {
  const f = stageEntryFixture();
  f.trigger.message.description = "The briefing concerns a catalogue studio.";
  f.findOrderWork.mockResolvedValue({
    orderId: f.task.orderId,
    taskId: f.task.id,
    storeId: f.task.storeId,
    customerId: f.task.customerId,
    paymentMode: "metered",
    workPricing: { mode: "metered", currencyId: "usd", reserveUsd: "2" },
  });

  const context = await f.service.contextForRun(f.input);

  expect(context.messages).toContainEqual({
    role: "user",
    content: f.trigger.message.description,
  });
  expect(context.messages.at(-1)?.content).toContain(
    "Continue from the request and materials that the customer already sent.",
  );
  expect(context.attachments).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: f.legacy.attachment.id }),
    ]),
  );
});

it.each([true, false])(
  "includes the order's latest original as an image-edit input only when the invoice is paid (%s)",
  async (paid) => {
    const f = fixture();
    const originalFileId = randomUUID();
    const previewFileId = randomUUID();
    const originalDigest = "e".repeat(64);
    f.postPreview(previewFileId);
    f.findWorkExecution.mockResolvedValue({
      taskId: f.task.id,
      storeId: f.task.storeId,
      result: {
        artifact: {
          originalFileId,
          imageOptions: { size: "4096x4096", quality: "max" },
        },
      },
    });
    f.getWork.mockResolvedValue({
      task: f.task,
      stage: { output: "image", actions: [] },
    });
    f.findOrderWork.mockResolvedValue({
      taskId: f.task.id,
      orderId: f.task.orderId,
      customerId: f.task.customerId,
      storeId: f.task.storeId,
      paid: paid ? { id: randomUUID() } : undefined,
      paymentMode: "fixed-result",
      files: [{ originalFileId, previewFileId, originalMimeType: "image/png" }],
    });
    const fileMetadata = [
      {
        id: originalFileId,
        adminTitle: "result.png",
        privateDigest: originalDigest,
        mimeType: "image/png",
      },
      {
        id: previewFileId,
        adminTitle: "preview.png",
        privateDigest: "f".repeat(64),
        mimeType: "image/png",
      },
    ];
    f.metadataByIds.mockImplementation(async (ids: string[]) =>
      fileMetadata.filter(({ id }) => ids.includes(id)),
    );
    const context = await f.service.contextForRun(f.input);
    expect(context.attachments.map(({ id }) => id)).toContain(
      f.legacy.attachment.id,
    );
    if (paid) {
      expect(context.attachments.at(-1)).toMatchObject({
        id: originalFileId,
        name: "result.png",
        digest: originalDigest,
        mimeType: "image/png",
      });
      expect(
        context.messages.some(({ content }) =>
          content.includes('"size":"4096x4096","quality":"max"'),
        ),
      ).toBe(true);
    } else {
      expect(context.attachments.map(({ id }) => id)).not.toContain(
        originalFileId,
      );
      expect(context.attachments.map(({ digest }) => digest)).not.toContain(
        originalDigest,
      );
    }
  },
);

it("delivers a zero-price settled reply only for its original buyer, order, message and manual transition", async () => {
  const task = {
    id: "task",
    stageId: "review",
    orderId: "order",
    storeId: "store",
    customerId: "buyer",
    status: "active",
    assigneeKind: "ai",
    assignmentRevision: 4,
    publicationId: "publication",
  };
  const execution = {
    id: "execution",
    eventId: "event",
    taskId: task.id,
    storeId: task.storeId,
    requesterId: task.customerId,
    executorId: "agent",
    stageId: "draft",
    assignmentRevision: 2,
    publicationId: task.publicationId,
    capability: "text",
    state: "settled",
    stepKey: "reply",
    maximum: "0",
    providerRequestId: "provider-id",
    result: { providerRequestId: "provider-id", text: "Approved text" },
  };
  const order = {
    kind: "individual-service",
    taskId: task.id,
    storeId: task.storeId,
    customerId: task.customerId,
    orderId: task.orderId,
  };
  const findWorkExecution = jest.fn().mockResolvedValue(execution);
  const findOrder = jest.fn().mockResolvedValue(order);
  const findInput = jest
    .fn()
    .mockResolvedValue([{ socialModuleMessageId: "message" }]);
  const transition = {
    revision: 9,
    actorKind: "manager",
    detail: { previousStageId: "draft", evidence: { kind: "manual" } },
  };
  const transitions = jest.fn().mockResolvedValue([transition]);
  const findMessageOwner = jest
    .fn()
    .mockResolvedValue([{ variant: "default", subjectId: task.customerId }]);
  const createWorkMessage = jest.fn(async (data: { description: string }) => ({
    ...data,
    id: "message-out",
  }));
  const linkExecutionMessage = jest.fn();
  const createProfileMessage = jest.fn();
  const createChatMessage = jest.fn();
  const appendThreadMessage = jest.fn();
  const queueConversationReply = jest.fn();
  const stores = async () => [{ variant: "crm-agent" }];
  const service = new Service({
    findWorkExecution,
    executionMessages: { find: findInput, link: linkExecutionMessage },
    module: {
      subjectsToSocialModuleProfiles: {
        find: async ({ params }: IFind) =>
          params.filters.and.some(({ column }) => column === "subjectId")
            ? [{ socialModuleProfileId: "profile" }]
            : findMessageOwner(),
      },
      subjectsToEcommerceModuleStores: {
        findWithCustomers: stores,
        find: stores,
      },
      identity: { find: async () => [{ id: "identity" }] },
      subjectsToIdentities: {
        find: async () => [{ subjectId: task.customerId }],
      },
    },
    modules: {
      crm: {
        tasksToStages: {
          findEvents: transitions,
          findByIdEvent: async () => ({
            id: execution.eventId,
            taskId: task.id,
            revision: 7,
            kind: "customer-message",
            assignmentRevision: 2,
            detail: { messageId: "message" },
          }),
        },
      },
      ecommerce: { order: { work: { findByOrder: findOrder } } },
      social: {
        message: {
          find: async () => [],
          findById: async () => ({ id: "message" }),
          createWorkMessage,
          bindWorkReply: jest.fn(),
        },
        threadsToCrmModuleTasks: {
          channels: async () => [{ chatId: "chat", threadId: "thread" }],
        },
        profilesToMessages: {
          find: async () => [{ profileId: "buyer-profile" }],
          create: createProfileMessage,
          markRead: jest.fn(),
        },
        profilesToChats: { find: async () => [{ profileId: "profile" }] },
        profile: {
          findById: async () => ({
            id: "profile",
            variant: "artificial-intelligence",
          }),
        },
        chatsToMessages: {
          find: async () => [{ chatId: "chat" }],
          create: createChatMessage,
        },
        threadsToMessages: {
          find: async () => [{ threadId: "thread" }],
          append: appendThreadMessage,
        },
        chat: {
          findById: async () => ({
            id: "chat",
            variant: "telegram",
            sourceSystemId: "123",
          }),
        },
        thread: { findById: async () => ({ id: "thread" }) },
      },
      notification: { topic: { queueConversationReply } },
    },
  } as never);
  const deliver = () =>
    service.deliverSettledTextAfterStageChange(task as never, execution.id);
  for (const patch of [
    { state: "received" },
    { requesterId: "another-buyer" },
    { capability: "image" },
    { stepKey: "stage-check" },
    {
      result: {
        ...execution.result,
        artifact: { originalFileId: "private-original" },
      },
    },
  ]) {
    findWorkExecution.mockResolvedValueOnce({ ...execution, ...patch });
    await expect(deliver()).resolves.toBe(false);
  }
  findOrder.mockResolvedValueOnce({ ...order, orderId: "another-order" });
  await expect(deliver()).resolves.toBe(false);
  findInput.mockResolvedValueOnce([
    { socialModuleMessageId: "another-message" },
  ]);
  await expect(deliver()).resolves.toBe(false);
  transitions.mockResolvedValueOnce([]);
  await expect(deliver()).resolves.toBe(false);
  transitions.mockResolvedValueOnce([
    {
      ...transition,
      detail: { ...transition.detail, evidence: { kind: "automatic" } },
    },
  ]);
  await expect(deliver()).resolves.toBe(false);
  findMessageOwner.mockResolvedValueOnce([
    { variant: "default", subjectId: "another-buyer" },
  ]);
  await expect(deliver()).resolves.toBe(false);
  expect(createWorkMessage).not.toHaveBeenCalled();
  expect(appendThreadMessage).not.toHaveBeenCalled();
  expect(queueConversationReply).not.toHaveBeenCalled();
  await expect(deliver()).resolves.toBe(true);
  expect(createWorkMessage).toHaveBeenCalledWith(
    expect.objectContaining({ description: "Approved text" }),
  );
  expect(createChatMessage).toHaveBeenCalledWith({
    data: { chatId: "chat", messageId: "message-out" },
  });
  expect(appendThreadMessage).toHaveBeenCalledWith({
    data: { threadId: "thread", messageId: "message-out" },
  });
  expect(createProfileMessage).toHaveBeenCalledWith({
    data: { profileId: "profile", messageId: "message-out" },
  });
  expect(linkExecutionMessage).toHaveBeenCalledWith({
    executionId: execution.id,
    socialModuleMessageId: "message-out",
    variant: "output",
  });
  expect(queueConversationReply).toHaveBeenCalledWith(
    expect.objectContaining({
      messageId: "message-out",
      description: "Approved text",
      destination: { provider: "telegram", account: "123" },
      fileIds: [],
    }),
  );
});
