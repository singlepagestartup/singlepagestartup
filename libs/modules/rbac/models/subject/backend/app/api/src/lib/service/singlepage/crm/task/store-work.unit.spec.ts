/**
 * BDD Suite: work in a store task
 * Given a store membership, funnel, assignment and conversation
 * When a member reads a task, hands it off, edits stages or opens a delivery
 * Then the response reflects their current access and the exact task and thread.
 */
import { randomUUID } from "node:crypto";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
import { Service as Subject } from "../../index";
import { Service as AssignmentCandidates } from "./assignment-candidates";

function subjectFixture(dependencies: object): Subject {
  const subject: Subject = Object.create(
    Subject.prototype,
    Object.getOwnPropertyDescriptors(dependencies),
  );
  Object.defineProperties(subject, {
    storeAccess: { value: subject.storeAccess },
    ecommerceModuleStoreFindByIdCrmModuleTaskOptions: {
      value: subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions,
    },
  });
  return subject;
}

function fixture() {
  const actorId = randomUUID();
  const assigneeId = randomUUID();
  const taskId = randomUUID();
  const storeId = randomUUID();
  const task = {
    id: taskId,
    storeId,
    revision: 3,
    assignmentRevision: 0,
    assigneeKind: null as "human" | "ai" | null,
    assigneeId: null as string | null,
    customerId: randomUUID(),
    orderId: null as string | null,
    stageId: "brief",
    openingKey: "customer-task",
  };
  const assigned = {
    ...task,
    assigneeId,
    assigneeKind: "ai",
    revision: 4,
    assignmentRevision: 1,
  };
  const get = jest.fn(async () => task);
  const originalBindings = {
    formIds: [randomUUID()],
  };
  const getFunnelForEdit = jest.fn(async () => ({
    bindings: originalBindings,
    definition: { stages: [{ id: "reply" }] },
  }));
  const getFunnelBySlug = jest.fn();
  const findOffers = jest.fn().mockResolvedValue([]);
  const findProducts = jest.fn().mockResolvedValue([]);
  const saveFunnel = jest.fn(async (data) => data);
  const editFunnel = jest.fn();
  const assign = jest.fn(async () => assigned);
  const transition = jest.fn();
  const assignStageEmployee = jest.fn();
  const getFunnel = jest.fn().mockResolvedValue({ definition: { stages: [] } });
  const history = jest.fn().mockResolvedValue({ items: [], nextCursor: "2" });
  const stageStates = jest
    .fn()
    .mockResolvedValue({ brief: "completed", result: "current" });
  const workspaceCustomerName = jest.fn().mockResolvedValue(undefined);
  const list = jest.fn().mockResolvedValue({ items: [task], nextCursor: null });
  const findOrder = jest.fn();
  const findOrderWork = jest.fn();
  const ensureAssignedAgentInThread = jest.fn();
  const resumeAssignedReply = jest.fn();
  const queueStageEntry = jest.fn();
  const wakePendingWork = jest.fn();
  let inTaskTransaction = false;
  const service = subjectFixture({
    protectedContent: {
      personalRoleId: async (id: string) => `role-${id}`,
      issueRecordPermissions: jest.fn(),
    },
    isAdmin: jest.fn(async () => true),
    findById: jest.fn(async ({ id }: { id: string }) => ({ id, slug: id })),
    module: {
      subjectsToEcommerceModuleStores: {
        lockMemberships: jest.fn().mockResolvedValue(undefined),
        find: jest.fn(async () => [
          {
            subjectId: actorId,
            ecommerceModuleStoreId: storeId,
            variant: "owner",
          },
        ]),
      },
      subjectsToSocialModuleProfiles: { find: jest.fn(async () => []) },
    },
    modules: {
      social: {
        threadsToCrmModuleTasks: {
          find: jest.fn().mockResolvedValue([]),
          channels: jest.fn().mockResolvedValue([]),
        },
      },
      ecommerce: {
        storesToCrmModuleFunnels: {
          get: getFunnelForEdit,
          getBySlug: getFunnelBySlug,
          save: saveFunnel,
          edit: editFunnel,
        },
        order: { findById: findOrder, work: { findByOrder: findOrderWork } },
        storesToProducts: { find: findOffers },
        product: { find: findProducts },
      },
      crm: {
        tasksToStages: {
          stageStates,
          visitedStageIds: jest.fn().mockResolvedValue(["brief", "result"]),
        },
        task: {
          get,
          getFunnel,
          history,
          list,
          assign,
          transition,
          withTask: jest.fn(
            async (
              _: unknown,
              action: (current: typeof task) => Promise<unknown>,
            ) => {
              inTaskTransaction = true;
              try {
                return await action(task);
              } finally {
                inTaskTransaction = false;
              }
            },
          ),
        },
      },
    },
    customerWork: {
      ensureAssignedAgentInThread,
      assignStageEmployee,
      resumeAssignedReply,
      queueStageEntry,
      wakePendingWork,
      workspaceChannel: jest.fn().mockResolvedValue(undefined),
      workspaceCustomerName,
      isAwaitingManager: jest.fn().mockResolvedValue(false),
    },
  });
  jest
    .spyOn(service.ecommerceModuleStoreFindByIdCrmModuleTaskOptions, "execute")
    .mockResolvedValue({
      canManageEmployees: true,
      participants: [{ id: assigneeId, name: "Редактор", kind: "ai" }],
      employees: [],
    });
  const assignment = {
    storeId,
    taskId,
    assigneeId,
    expectedRevision: task.revision,
    operationKey: randomUUID(),
  };
  return {
    service,
    actorId,
    assignment,
    task,
    assigned,
    assign,
    transition,
    assignStageEmployee,
    getFunnelForEdit,
    getFunnelBySlug,
    findOffers,
    findProducts,
    originalBindings,
    saveFunnel,
    editFunnel,
    getFunnel,
    history,
    stageStates,
    workspaceCustomerName,
    findOrder,
    findOrderWork,
    ensureAssignedAgentInThread,
    resumeAssignedReply,
    queueStageEntry,
    wakePendingWork,
    inTaskTransaction: () => inTaskTransaction,
  };
}

it("uses the same chat roster in detail and assignment and attaches only the selected profile inside the transaction", async () => {
  const f = fixture();
  const createdAt = new Date();
  const channel = {
    id: randomUUID(),
    chatId: randomUUID(),
    threadId: randomUUID(),
    title: "Task chat",
    deletedAt: null,
    crmModuleTaskId: f.task.id,
    openingKey: f.task.openingKey,
    createdAt,
    updatedAt: createdAt,
    variant: "default",
    orderIndex: 0,
    className: null,
  };
  const person = {
    id: f.assignment.assigneeId,
    name: "Operator",
    kind: "human" as const,
    profileId: randomUUID(),
  };
  const roster = [
    person,
    {
      ...person,
      id: randomUUID(),
      name: "Other operator",
      profileId: randomUUID(),
    },
  ];
  jest.spyOn(f.service.storeAccess, "taskAccess").mockResolvedValue({
    canManageTasks: true,
    canManageEmployees: false,
    canReadCosts: false,
  });
  jest
    .mocked(f.service.customerWork.workspaceChannel)
    .mockResolvedValue(channel);
  Object.assign(f.service.module, {
    subjectsToSocialModuleProfiles: { find: jest.fn().mockResolvedValue([]) },
  });
  const assignments: Pick<typeof f.assigned, "assigneeId" | "assigneeKind">[] =
    [];
  Object.assign(f.service.modules.crm.task, {
    assign: async ({
      assigneeId,
      assigneeKind,
    }: (typeof assignments)[number]) => {
      assignments.push({ assigneeId, assigneeKind });
      return { ...f.assigned, assigneeId, assigneeKind };
    },
  });
  const memberships: {
    chatId: string;
    profileId: string;
    inTransaction: boolean;
  }[] = [];
  Object.assign(f.service.modules.social, {
    profilesToChats: {
      find: jest.fn().mockResolvedValue([]),
      create: async ({
        data,
      }: {
        data: { chatId: string; profileId: string };
      }) => {
        memberships.push({ ...data, inTransaction: f.inTaskTransaction() });
      },
    },
  });
  const read = jest
    .spyOn(AssignmentCandidates.prototype, "read")
    .mockImplementation(async (task, scope) =>
      task.id === f.task.id &&
      task.storeId === f.task.storeId &&
      scope.chatId === channel.chatId &&
      scope.threadId === channel.threadId
        ? roster
        : [],
    );
  try {
    await expect(
      f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
        f.actorId,
        {
          storeId: f.task.storeId,
          taskId: f.task.id,
        },
      ),
    ).resolves.toMatchObject({ assignmentCandidates: roster });
    expect(memberships).toEqual([]);
    await expect(
      f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
        f.actorId,
        {
          ...f.assignment,
          assigneeId: randomUUID(),
        },
      ),
    ).rejects.toThrow("assignee must be available for this task");
    expect(assignments).toEqual([]);
    expect(memberships).toEqual([]);
    await expect(
      f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
        f.actorId,
        f.assignment,
      ),
    ).resolves.toMatchObject({
      kind: "assign",
      data: { id: f.task.id, assigneeId: person.id, assigneeKind: person.kind },
    });
    const expectedMembership = {
      chatId: channel.chatId,
      profileId: person.profileId,
      inTransaction: true,
    };
    expect(memberships).toEqual([expectedMembership]);
    Object.assign(f.task, { status: "closed" });
    await expect(
      f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
        f.actorId,
        {
          storeId: f.task.storeId,
          taskId: f.task.id,
        },
      ),
    ).resolves.toMatchObject({ assignmentCandidates: roster });
    await expect(
      f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
        f.actorId,
        f.assignment,
      ),
    ).rejects.toThrow("The task is closed");
    expect(assignments).toEqual([
      { assigneeId: person.id, assigneeKind: person.kind },
    ]);
    expect(memberships).toEqual([expectedMembership]);
  } finally {
    read.mockRestore();
  }
});

it("resumes an unanswered reply after a manual CRM transition assigns another agent", async () => {
  const f = fixture();
  f.task.assigneeKind = "human";
  f.task.assigneeId = f.actorId;
  const nextStage = {
    id: "next",
    defaultAssigneeSubjectId: f.assigned.assigneeId,
  };
  const moved = { ...f.task, stageId: nextStage.id, revision: 4 };
  const assigned = { ...f.assigned, stageId: nextStage.id, revision: 5 };
  const resumed = { ...assigned, revision: 6 };
  f.getFunnel.mockResolvedValue({
    definition: { stages: [{ id: f.task.stageId }, nextStage] },
  });
  f.transition.mockResolvedValue(moved);
  f.assignStageEmployee.mockImplementation(async (task, stage) =>
    task.id === moved.id &&
    task.revision === moved.revision &&
    task.stageId === nextStage.id &&
    stage.id === nextStage.id &&
    stage.defaultAssigneeSubjectId === assigned.assigneeId
      ? assigned
      : task,
  );
  f.resumeAssignedReply.mockImplementation(async (task, actorId) =>
    actorId === f.actorId ? { ...task, revision: resumed.revision } : undefined,
  );
  const workerNotifications: { taskId: string; inTransaction: boolean }[] = [];
  f.wakePendingWork.mockImplementation((taskId: string) => {
    workerNotifications.push({ taskId, inTransaction: f.inTaskTransaction() });
  });
  const { storeId, taskId, expectedRevision } = f.assignment;
  const command = {
    kind: "transition" as const,
    transition: {
      storeId,
      taskId,
      expectedRevision,
      operationKey: randomUUID(),
      actionId: "move",
      reason: "Move the task",
    },
  };
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate.execute(
      f.actorId,
      command.transition,
    ),
  ).resolves.toMatchObject({
    kind: "transition",
    data: resumed,
  });
  const notification = { taskId, inTransaction: false };
  expect(workerNotifications).toEqual([notification]);

  f.assignStageEmployee.mockResolvedValue(moved);
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate.execute(
      f.actorId,
      command.transition,
    ),
  ).resolves.toMatchObject({
    kind: "transition",
    data: moved,
  });
  expect(workerNotifications).toEqual([notification]);
});

it("continues an opted-in cover after a manual transition with the same assignee", async () => {
  const f = fixture();
  f.task.assigneeId = f.assignment.assigneeId;
  f.task.assigneeKind = "ai";
  f.task.assignmentRevision = 1;
  const stage = {
    id: "image",
    output: "image",
  };
  const moved = {
    ...f.task,
    orderId: randomUUID(),
    stageId: stage.id,
    revision: 4,
  };
  f.getFunnel.mockResolvedValue({
    definition: { stages: [{ id: f.task.stageId }, stage] },
  });
  f.transition.mockResolvedValue(moved);
  f.assignStageEmployee.mockResolvedValue(moved);
  f.queueStageEntry.mockImplementation(async (task) => ({
    ...task,
    revision: task.revision + 1,
  }));
  f.resumeAssignedReply.mockRejectedValue(
    new Error("Reply resumption is unavailable"),
  );
  const workerNotifications: { taskId: string; inTransaction: boolean }[] = [];
  f.wakePendingWork.mockImplementation((taskId: string) => {
    workerNotifications.push({ taskId, inTransaction: f.inTaskTransaction() });
  });
  const { storeId, taskId, expectedRevision } = f.assignment;
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate.execute(
      f.actorId,
      {
        storeId,
        taskId,
        expectedRevision,
        operationKey: randomUUID(),
        actionId: "make",
        reason: "Brief is ready",
      },
    ),
  ).resolves.toMatchObject({
    kind: "transition",
    data: { ...moved, revision: 5 },
  });
  expect(workerNotifications).toEqual([{ taskId, inTransaction: false }]);
});

it("lets a manager who owns a legacy test as buyer take the task, then return it to its stage agent", async () => {
  const f = fixture();
  f.task.customerId = f.actorId;
  f.task.openingKey = "store-test:legacy";
  f.task.assigneeId = f.assignment.assigneeId;
  f.task.assigneeKind = "ai";
  const agent = {
    id: f.assignment.assigneeId,
    name: "Редактор",
    kind: "ai" as const,
  };
  const manager = { id: f.actorId, name: "Менеджер", kind: "human" as const };
  jest
    .mocked(f.service.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.execute)
    .mockResolvedValue({
      ...(await f.service.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.execute(
        f.actorId,
        f.task.storeId,
      )),
      participants: [agent, manager],
    });
  f.getFunnel.mockResolvedValue({
    definition: {
      stages: [{ id: "brief", defaultAssigneeSubjectId: agent.id }],
    },
  });
  const taken = {
    ...f.task,
    assigneeId: manager.id,
    assigneeKind: "human",
    revision: 4,
    assignmentRevision: 1,
  };
  const returned = {
    ...taken,
    assigneeId: agent.id,
    assigneeKind: "ai",
    revision: 5,
    assignmentRevision: 2,
  };
  const resumed = { ...returned, revision: 6 };
  const assignmentWrites: {
    actorId: string;
    actorKind: string;
    mode: string | undefined;
  }[] = [];
  Object.assign(f.service.modules.crm.task, {
    assign: jest.fn(
      async (
        input: Pick<typeof f.task, "assigneeId" | "assigneeKind"> & {
          actorId: string;
        },
        actorKind: string,
        mode?: string,
      ) => {
        assignmentWrites.push({ actorId: input.actorId, actorKind, mode });
        const saved = f.task.revision === 3 ? taken : returned;
        return {
          ...saved,
          assigneeId: input.assigneeId,
          assigneeKind: input.assigneeKind,
        };
      },
    ),
  });
  f.resumeAssignedReply.mockImplementation(async (task) => ({
    ...task,
    revision: resumed.revision,
  }));
  const workerNotifications: { taskId: string; inTransaction: boolean }[] = [];
  f.wakePendingWork.mockImplementation((taskId: string) => {
    workerNotifications.push({ taskId, inTransaction: f.inTaskTransaction() });
  });
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
      manager.id,
      { ...f.assignment, assigneeId: manager.id },
    ),
  ).resolves.toMatchObject({
    kind: "assign",
    data: taken,
  });
  expect(workerNotifications).toEqual([]);
  Object.assign(f.task, taken);

  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
      manager.id,
      {
        ...f.assignment,
        operationKey: randomUUID(),
        expectedRevision: 4,
      },
    ),
  ).resolves.toMatchObject({
    kind: "assign",
    data: resumed,
  });
  expect(assignmentWrites).toEqual([
    { actorId: manager.id, actorKind: "manager", mode: undefined },
    { actorId: manager.id, actorKind: "manager", mode: "stage" },
  ]);
  expect(workerNotifications).toEqual([
    { taskId: f.task.id, inTransaction: false },
  ]);
  expect(f.ensureAssignedAgentInThread).toHaveBeenLastCalledWith(returned);
});

it("offers a buyer handoff only to a real manager of the exact store", async () => {
  const storeId = randomUUID();
  const otherStoreId = randomUUID();
  const buyer = { id: randomUUID(), variant: "default" };
  const automated = { id: randomUUID(), variant: "agent" };
  const manager = { id: randomUUID(), variant: "default" };
  const grants = [
    { subjectId: buyer.id, ecommerceModuleStoreId: storeId, variant: "owner" },
    {
      subjectId: automated.id,
      ecommerceModuleStoreId: storeId,
      variant: "crm-manager",
    },
    {
      subjectId: manager.id,
      ecommerceModuleStoreId: otherStoreId,
      variant: "crm-manager",
    },
  ];
  const service = subjectFixture({
    findById: async ({ id }: { id: string }) =>
      [buyer, automated, manager].find((person) => person.id === id),
    module: {
      subjectsToEcommerceModuleStores: {
        find: async () => grants,
        findWithCustomers: async () => grants,
      },
    },
  });
  await expect(
    service.taskChat.hasHandoffManager(storeId, buyer.id),
  ).resolves.toBe(false);
  await expect(
    service.taskChat.hasHandoffManager(otherStoreId, buyer.id),
  ).resolves.toBe(true);
  grants.push({
    subjectId: manager.id,
    ecommerceModuleStoreId: storeId,
    variant: "crm-manager",
  });
  await expect(
    service.taskChat.hasHandoffManager(storeId, buyer.id),
  ).resolves.toBe(true);
});

it("includes recorded stage visits separately from a paginated history page", async () => {
  const f = fixture();
  jest.spyOn(f.service.storeAccess, "taskAccess").mockResolvedValue({
    canManageTasks: true,
    canReadCosts: false,
    canManageEmployees: false,
  });
  const { storeId, taskId } = f.assignment;
  f.task.stageId = "result";
  f.stageStates.mockImplementation(async (id: string) =>
    id === taskId ? { brief: "completed", result: "current" } : {},
  );
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
      f.actorId,
      { storeId, taskId, limit: 1 },
    ),
  ).resolves.toMatchObject({
    stageStates: { brief: "completed", result: "current" },
    visitedStageIds: ["brief", "result"],
    history: { items: [], nextCursor: "2" },
  });
});

it("projects the task buyer’s public profile name on both CRM reads and keeps the historical label when unresolved", async () => {
  const f = fixture();
  jest.spyOn(f.service.storeAccess, "taskAccess").mockResolvedValue({
    canManageTasks: true,
    canReadCosts: false,
    canManageEmployees: false,
  });
  const { storeId, taskId } = f.assignment;
  f.workspaceCustomerName.mockImplementation(async (task: typeof f.task) =>
    task.customerId === f.task.customerId ? "Марина Лапина" : undefined,
  );
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(f.actorId, {
      storeId,
    }),
  ).resolves.toMatchObject({
    items: [{ customerName: "Марина Лапина" }],
  });
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
      f.actorId,
      { storeId, taskId },
    ),
  ).resolves.toMatchObject({ task: { customerName: "Марина Лапина" } });
  f.workspaceCustomerName.mockResolvedValue(undefined);
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(f.actorId, {
      storeId,
    }),
  ).resolves.toMatchObject({
    items: [{ customerName: f.task.customerId }],
  });
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
      f.actorId,
      { storeId, taskId },
    ),
  ).resolves.toMatchObject({ task: { customerName: f.task.customerId } });
});

it.each([
  ["original recorded", true, true],
  ["receipt only", false, false],
] as const)(
  "reports payment and original delivery separately when %s",
  async (_, hasResult, originalDelivered) => {
    const f = fixture();
    jest.spyOn(f.service.storeAccess, "taskAccess").mockResolvedValue({
      canManageTasks: true,
      canReadCosts: false,
      canManageEmployees: false,
    });
    const orderId = randomUUID();
    f.task.orderId = orderId;
    f.findOrder.mockResolvedValue({ id: orderId, status: "delivered" });
    f.findOrderWork.mockResolvedValue({
      orderId,
      storeId: f.task.storeId,
      taskId: f.task.id,
      customerId: f.task.customerId,
      kind: "individual-service",
      state: "delivered",
      paid: { id: "payment", fileId: hasResult ? "preview" : null },
      files: hasResult ? [{ id: "preview", originalFileId: "original" }] : [],
      receiptFileId: "receipt",
      resultFileId: hasResult ? "original" : null,
      deliveredAt: new Date(),
    });
    const { storeId, taskId } = f.assignment;
    await expect(
      f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
        f.actorId,
        { storeId, taskId },
      ),
    ).resolves.toMatchObject({
      order: {
        id: orderId,
        status: "delivered",
        paymentStatus: "paid",
        workState: "delivered",
        originalDelivered,
      },
    });
  },
);

it("withholds training tasks from CRM detail and assignments", async () => {
  const f = fixture();
  const { storeId, taskId } = f.assignment;
  jest.mocked(f.service.isAdmin).mockResolvedValue(false);
  Object.assign(f.service.module.subjectsToEcommerceModuleStores, {
    find: async () => [
      {
        subjectId: f.actorId,
        ecommerceModuleStoreId: storeId,
        variant: "crm-manager",
      },
    ],
  });
  Object.assign(f.service.modules.crm.task, {
    assign: async ({
      assigneeId,
      assigneeKind,
    }: Pick<typeof f.assigned, "assigneeId" | "assigneeKind">) =>
      Object.assign(f.task, { assigneeId, assigneeKind }),
  });
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
      f.actorId,
      { storeId, taskId },
    ),
  ).resolves.toMatchObject({ task: { id: taskId }, canManageTasks: true });

  f.task.openingKey = `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}private`;
  const trainingTask = { ...f.task };
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
      f.actorId,
      { storeId, taskId },
    ),
  ).rejects.toThrow("Not Found error");
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
      f.actorId,
      f.assignment,
    ),
  ).rejects.toThrow("Not Found error");
  expect(f.task).toEqual(trainingTask);
});

it.each(["owner", "crm-manager"])(
  "lets a %s manage every stage only in their store",
  async (variant) => {
    const f = fixture();
    jest
      .mocked(
        f.service.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.execute,
      )
      .mockRestore();
    jest.mocked(f.service.isAdmin).mockResolvedValue(false);
    const base = {
      storeId: f.task.storeId,
      funnelId: randomUUID(),
      expectedRevision: 3,
    };
    const product = { id: randomUUID(), title: { ru: "Товар" } };
    const offer = { id: randomUUID(), productId: product.id };
    const saved = {
      ...base,
      id: base.funnelId,
      bindings: { productIds: [], offerIds: [offer.id], ...f.originalBindings },
      definition: {
        initialStageId: "brief",
        stages: [{ id: "brief", name: "Бриф", actions: [] }],
      },
    };
    let persisted: typeof saved | undefined;
    f.editFunnel.mockImplementation(async () => {
      persisted = saved;
      return persisted;
    });
    const grant = {
      subjectId: f.actorId,
      ecommerceModuleStoreId: base.storeId,
      variant: "crm-worker",
    };
    const findGrants = jest.fn().mockResolvedValue([grant]);
    Object.assign(f.service.module.subjectsToEcommerceModuleStores, {
      find: findGrants,
    });
    f.findOffers.mockResolvedValue([offer]);
    f.findProducts.mockResolvedValue([product]);
    const edits = [
      () =>
        f.service.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate.execute(
          f.actorId,
          { ...base, name: "Воронка" },
        ),
      () =>
        f.service.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate.execute(
          f.actorId,
          {
            ...base,
            stage: { ...saved.definition.stages[0], id: "intro" },
          },
        ),
      () =>
        f.service.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate.execute(
          f.actorId,
          {
            ...base,
            stage: saved.definition.stages[0],
          },
        ),
      () =>
        f.service.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate.execute(
          f.actorId,
          {
            ...base,
            stageId: "brief",
            targetStageId: "review",
          },
        ),
      () =>
        f.service.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete.execute(
          f.actorId,
          {
            ...base,
            stageId: "review",
            targetStageId: "brief",
          },
        ),
    ];
    for (const edit of edits) {
      await expect(edit()).rejects.toThrow("Store CRM access");
      expect(persisted).toBeUndefined();
    }
    findGrants.mockResolvedValue([{ ...grant, variant }]);
    for (const edit of edits) {
      await expect(edit()).resolves.toMatchObject({ data: saved });
    }
  },
);

it("validates the saved stage employee in the selected store", async () => {
  const f = fixture();
  jest
    .mocked(f.service.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.execute)
    .mockRestore();
  jest.mocked(f.service.isAdmin).mockResolvedValue(false);
  Object.assign(f.service.module.subjectsToEcommerceModuleStores, {
    find: jest.fn().mockResolvedValue([
      {
        subjectId: f.actorId,
        ecommerceModuleStoreId: f.task.storeId,
        variant: "crm-manager",
      },
    ]),
  });
  const command = {
    kind: "save-funnel-stage" as const,
    funnel: {
      storeId: f.task.storeId,
      funnelId: randomUUID(),
      expectedRevision: 3,
      stage: {
        id: "brief",
        name: "Brief",
        actions: [],
        defaultAssigneeSubjectId: randomUUID(),
      },
    },
  };
  let saved = {
    kind: "consultation",
    definition: {
      initialStageId: "brief",
      stages: [
        { ...command.funnel.stage, defaultAssigneeSubjectId: f.actorId },
      ],
    },
  };
  f.editFunnel.mockImplementation(async ({ funnel }, _actor, options) => {
    const definition = {
      initialStageId: "brief",
      stages: [funnel.stage],
    };
    await options.validateStage(definition, saved);
    saved = { ...saved, definition };
    return saved;
  });
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate.execute(
      f.actorId,
      command.funnel,
    ),
  ).rejects.toThrow("assignee must be linked to this store");
  expect(saved.definition.stages[0].defaultAssigneeSubjectId).toBe(f.actorId);
  await expect(
    f.service.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate.execute(
      f.actorId,
      {
        ...command.funnel,
        stage: { ...command.funnel.stage, defaultAssigneeSubjectId: f.actorId },
      },
    ),
  ).resolves.toMatchObject({
    kind: command.kind,
    data: {
      definition: { stages: [{ defaultAssigneeSubjectId: f.actorId }] },
    },
  });
});

function conversation(variant: "crm-manager" | "crm-worker" | "owner") {
  const actorId = randomUUID();
  const scope = {
    storeId: randomUUID(),
    taskId: randomUUID(),
    chatId: randomUUID(),
    threadId: randomUUID(),
  };
  const task = {
    id: scope.taskId,
    storeId: scope.storeId,
    customerId: randomUUID(),
    openingKey: "customer-order",
    assigneeId: randomUUID(),
    assigneeKind: "human",
    status: "active",
    orderId: null as string | null,
    outcome: null as string | null,
  };
  const message = { id: randomUUID(), description: "Task message" };
  const action = { id: randomUUID(), variant: "ai-execution" };
  const profile = {
    id: "actor-profile",
    title: { en: "Staff" },
    metadata: { privateNote: "Personal note" },
    allowedMcpServerIds: ["singlepagestartup"],
  };
  const customerWork = {
    workspaceChannel: jest.fn(async () => scope),
    postTaskMessage: jest.fn(async () => message),
    wakePendingWork: jest.fn(),
    threadAttachment: jest.fn(async () => ({ name: "brief.txt" })),
  };
  const social = {
    chatsToThreads: {
      find: async () => [
        { chatId: scope.chatId, threadId: scope.threadId, variant: "default" },
      ],
    },
    threadsToCrmModuleTasks: {
      channels: jest.fn(async () => [{ ...scope, crmModuleTaskId: task.id }]),
      forThread: jest.fn(),
    },
    thread: { findById: jest.fn() },
    chatsToMessages: { find: jest.fn(async () => [{ messageId: message.id }]) },
    threadsToMessages: {
      find: jest.fn(async () => [{ messageId: message.id }]),
    },
    message: { find: jest.fn(async () => [message]) },
    chatsToActions: { find: jest.fn(async () => [{ actionId: action.id }]) },
    threadsToActions: { find: jest.fn(async () => [{ actionId: action.id }]) },
    action: { find: jest.fn(async () => [action]) },
    profilesToActions: { find: jest.fn(async () => []) },
    profilesToChats: {
      find: jest.fn(async ({ params }) =>
        params.filters.and.some(
          (filter: { column: string; value: string }) =>
            filter.column === "variant" && filter.value === "participant",
        )
          ? []
          : [{ chatId: scope.chatId, profileId: profile.id }],
      ),
    },
    profilesToMessages: {
      find: jest.fn(async () => [
        {
          messageId: message.id,
          profileId: "actor-profile",
          variant: "default",
        },
      ]),
    },
    profile: {
      findById: jest.fn(async () => profile),
      find: jest.fn(async () => [profile]),
      profilePresentation: jest.fn(async () => ({
        id: "actor-profile",
        title: { en: "Staff" },
        subtitle: {},
        avatar: null,
      })),
    },
    messagesToFileStorageModuleFiles: { find: jest.fn(async () => []) },
  };
  const orderWork = { findByOrder: jest.fn() };
  const privateFiles = { findById: jest.fn() };
  const hasGrant = jest.fn().mockResolvedValue(true);
  const service = subjectFixture({
    repository: { withSubjectLock: jest.fn(async (_, action) => action()) },
    protectedContent: { hasGrant },
    isAdmin: jest.fn(async () => false),
    module: {
      subjectsToSocialModuleProfiles: {
        find: jest.fn(async () => [{ socialModuleProfileId: profile.id }]),
      },
      subjectsToEcommerceModuleStores: {
        find: jest.fn(async () => [
          { variant, subjectId: actorId, ecommerceModuleStoreId: task.storeId },
        ]),
      },
    },
    modules: {
      social,
      ecommerce: { order: { work: orderWork } },
      fileStorage: { file: { privateContent: privateFiles } },
      crm: {
        task: {
          get: jest.fn(async () => task),
          getFunnel: jest.fn(async () => ({ kind: "consultation" })),
          withTask: jest.fn(async (_, fn) => fn(task)),
        },
      },
    },
    customerWork,
  });
  return {
    actorId,
    scope,
    service,
    task,
    message,
    action,
    profile,
    social,
    customerWork,
    orderWork,
    privateFiles,
    hasGrant,
  };
}

it("lets the store owner read a task discussion without a personal chat grant", async () => {
  const { service, actorId, scope, hasGrant } = conversation("owner");
  hasGrant.mockResolvedValue(false);
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      scope,
    ),
  ).resolves.toBeDefined();
});

it("denies the current manager's conversation after its exact scope is revoked", async () => {
  const { service, actorId, scope, hasGrant } = conversation("crm-manager");
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      scope,
    ),
  ).resolves.toBeDefined();
  hasGrant.mockResolvedValue(false);
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      scope,
    ),
  ).rejects.toThrow("unavailable");
});

it("lets managers read and reply in the task chat while another employee is assigned", async () => {
  const {
    service,
    scope,
    actorId,
    task,
    message,
    action,
    profile,
    customerWork,
    social,
  } = conversation("crm-manager");
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      scope,
    ),
  ).resolves.toMatchObject({
    canSend: true,
    messages: [{ id: message.id }],
    actions: [{ id: action.id }],
    participants: [{ ...profile, metadata: {}, allowedMcpServerIds: [] }],
  });
  expect(social.threadsToMessages.find).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "threadId", method: "eq", value: scope.threadId }],
      },
    },
  });
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      { ...scope, threadId: randomUUID() },
    ),
  ).rejects.toThrow("task conversation is unavailable");
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      { ...scope, chatId: randomUUID() },
    ),
  ).rejects.toThrow("task conversation is unavailable");
  const reply = { text: "Reply", operationKey: randomUUID() };
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      scope,
      reply,
    ),
  ).resolves.toMatchObject({
    id: message.id,
    authorProfileIds: [profile.id],
  });
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      { ...scope, threadId: randomUUID() },
      reply,
    ),
  ).rejects.toThrow("task conversation is unavailable");
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      { ...scope, chatId: randomUUID() },
      reply,
    ),
  ).rejects.toThrow("task conversation is unavailable");
  expect(customerWork.postTaskMessage.mock.calls).toEqual([
    [
      task,
      {
        customerId: actorId,
        profileId: profile.id,
        chatId: scope.chatId,
        threadId: scope.threadId,
        text: reply.text,
        sourceSystemId: reply.operationKey,
        hasAttachments: false,
        attachments: undefined,
      },
    ],
  ]);
});

it("lets a store worker reply only while the worker is the exact human assignee", async () => {
  const { service, scope, actorId, task, message, customerWork } =
    conversation("crm-worker");
  const reply = { text: "Reply", operationKey: randomUUID() };
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      scope,
    ),
  ).rejects.toThrow("CRM task is unavailable");
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      scope,
      { ...reply, operationKey: randomUUID() },
    ),
  ).rejects.toThrow("CRM task is unavailable");
  task.assigneeId = actorId;
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      scope,
    ),
  ).resolves.toMatchObject({
    canSend: true,
  });
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      scope,
      reply,
    ),
  ).resolves.toMatchObject({
    id: message.id,
    authorProfileIds: ["actor-profile"],
  });
  expect(customerWork.postTaskMessage).toHaveBeenCalledWith(task, {
    customerId: actorId,
    profileId: "actor-profile",
    chatId: scope.chatId,
    threadId: scope.threadId,
    text: reply.text,
    sourceSystemId: reply.operationKey,
    hasAttachments: false,
    attachments: undefined,
  });
  task.assigneeKind = "ai";
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      scope,
    ),
  ).rejects.toThrow("CRM task is unavailable");
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      scope,
      { ...reply, operationKey: randomUUID() },
    ),
  ).rejects.toThrow("CRM task is unavailable");
  task.assigneeKind = "human";
  task.assigneeId = randomUUID();
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      scope,
      { ...reply, operationKey: randomUUID() },
    ),
  ).rejects.toThrow("CRM task is unavailable");
  expect(customerWork.postTaskMessage).toHaveBeenCalledTimes(1);
});

it("checks attachment membership after authorizing the exact task and thread", async () => {
  const { service, scope, actorId, message, customerWork, social } =
    conversation("crm-manager");
  const attachment = { messageId: message.id, attachmentId: randomUUID() };
  const request = new Request("http://localhost/attachment");
  const contents = "Task brief contents";
  const files = new Map([
    [`${scope.threadId}/${message.id}/${attachment.attachmentId}`, contents],
  ]);
  const readFile = jest.fn(
    async (
      input: typeof attachment & { threadId: string; request: Request },
    ) => {
      const body = files.get(
        `${input.threadId}/${input.messageId}/${input.attachmentId}`,
      );
      return body && input.request === request
        ? new Response(body)
        : new Response(null, { status: 404 });
    },
  );
  Object.assign(customerWork, { threadAttachment: readFile });
  const response =
    await service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById.execute(
      actorId,
      scope,
      attachment,
      request,
    );
  expect(response.status).toBe(200);
  expect(await response.text()).toBe(contents);
  social.chatsToMessages.find.mockResolvedValueOnce([]);
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById.execute(
      actorId,
      scope,
      attachment,
      request,
    ),
  ).rejects.toThrow("message attachment is unavailable");
  expect(readFile).toHaveBeenCalledTimes(1);
});

it("keeps completed order history available to an authorized worker without accepting replies", async () => {
  const { service, scope, actorId, task, message, customerWork } =
    conversation("crm-worker");
  task.assigneeId = actorId;
  task.status = "closed";
  task.orderId = randomUUID();
  task.outcome = "completed";
  const reply = { text: "Reply", operationKey: randomUUID() };
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      scope,
    ),
  ).resolves.toMatchObject({
    canSend: false,
    messages: [message],
  });
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      scope,
      reply,
    ),
  ).rejects.toThrow("read-only");
  task.assigneeId = randomUUID();
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      scope,
      reply,
    ),
  ).rejects.toThrow("CRM task is unavailable");
  expect(customerWork.postTaskMessage).not.toHaveBeenCalled();
});

it("authorizes completed task previews and delivered originals within the exact workspace scope", async () => {
  const { service, scope, actorId, task, orderWork, privateFiles, social } =
    conversation("crm-manager");
  const orderId = randomUUID();
  const preview = randomUUID();
  const result = randomUUID();
  const receipt = randomUUID();
  const attachment = {
    id: preview,
    previewFileId: preview,
    previewMimeType: "image/png",
    originalFileId: result,
  };
  const work = {
    orderId,
    storeId: scope.storeId,
    taskId: scope.taskId,
    customerId: task.customerId,
    files: [attachment],
    decisions: [],
    resultFileId: result,
    paid: { fileId: preview },
    receiptFileId: receipt,
    deliveredAt: new Date().toISOString(),
  };
  task.orderId = orderId;
  task.status = "closed";
  task.assigneeId = actorId;
  orderWork.findByOrder.mockResolvedValue(work);
  const previewFile = {
    id: preview,
    name: "preview.png",
    mimeType: "image/png",
    bytes: Uint8Array.of(1, 2, 3),
  };
  const resultFile = {
    id: result,
    name: "result.png",
    mimeType: "image/png",
    bytes: Uint8Array.of(4, 5, 6),
  };
  const files = new Map([
    [preview, previewFile],
    [result, resultFile],
    [
      receipt,
      {
        id: receipt,
        name: "receipt.pdf",
        mimeType: "application/pdf",
        bytes: Uint8Array.of(7, 8, 9),
      },
    ],
  ]);
  privateFiles.findById.mockImplementation(
    async ({ id }) => files.get(id) ?? null,
  );

  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      scope,
    ),
  ).resolves.toMatchObject({
    canSend: true,
    order: {
      orderId,
      files: [
        {
          id: attachment.id,
          preview: { id: preview },
          previewMimeType: "image/png",
        },
      ],
      result: { id: result },
      receipt: null,
    },
  });
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById.execute(
      actorId,
      scope,
      preview,
    ),
  ).resolves.toEqual(previewFile);
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById.execute(
      actorId,
      scope,
      result,
    ),
  ).resolves.toEqual(resultFile);
  const discussion = { ...scope, threadId: randomUUID() };
  social.threadsToCrmModuleTasks.forThread.mockResolvedValue({
    crmModuleTaskId: task.id,
    chatId: scope.chatId,
    threadId: discussion.threadId,
  });
  social.thread.findById.mockResolvedValue({ title: "Доставка" });
  const view =
    await service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
      actorId,
      discussion,
    );
  expect(view.title).toBe("Доставка");
  const previewPath = view.order?.files[0].preview?.path;
  expect(previewPath).toBe(
    `/api/rbac/subjects/${actorId}/ecommerce-module/stores/${discussion.storeId}/crm-module/tasks/${discussion.taskId}/social-module/chats/${discussion.chatId}/threads/${discussion.threadId}/artifacts/${preview}`,
  );
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById.execute(
      actorId,
      discussion,
      preview,
    ),
  ).resolves.toEqual(previewFile);
  social.threadsToCrmModuleTasks.forThread.mockResolvedValueOnce({
    crmModuleTaskId: randomUUID(),
    chatId: scope.chatId,
  });
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById.execute(
      actorId,
      discussion,
      preview,
    ),
  ).rejects.toThrow("task conversation is unavailable");
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById.execute(
      actorId,
      scope,
      receipt,
    ),
  ).rejects.toThrow("result file is unavailable");
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById.execute(
      actorId,
      { ...scope, chatId: randomUUID() },
      preview,
    ),
  ).rejects.toThrow("task conversation is unavailable");
  orderWork.findByOrder.mockResolvedValueOnce({
    ...work,
    taskId: randomUUID(),
  });
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById.execute(
      actorId,
      scope,
      preview,
    ),
  ).rejects.toThrow("result file is unavailable");
  orderWork.findByOrder.mockResolvedValueOnce({ ...work, deliveredAt: null });
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById.execute(
      actorId,
      scope,
      result,
    ),
  ).rejects.toThrow("result file is unavailable");
  orderWork.findByOrder.mockResolvedValueOnce({ ...work, paid: null });
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById.execute(
      actorId,
      scope,
      result,
    ),
  ).rejects.toThrow("result file is unavailable");
  await expect(
    service.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
      actorId,
      scope,
      { text: "Reply", operationKey: randomUUID() },
    ),
  ).resolves.toHaveProperty("id");
});
