/**
 * BDD Suite: Tool access in employee conversations
 * Given an employee with a sender-authorized MCP session
 * When a message or assignment selects a tool
 * Then the tool receives only the data and authority of that conversation.
 */
import { randomUUID } from "node:crypto";
import { McpSenderSession } from "../../social-module/profile/mcp/sender-session";
jest.mock("../../social-module/profile/mcp/sender-session");
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "scope-test-jwt",
}));

import { Service } from "./index";
import { Service as Training } from "../../../startup/ecommerce/store/training";
import { storefrontConsultationPrefix } from "@sps/rbac/models/subject/sdk/model";
import { McpWork } from "@sps/rbac/models/execution/backend/app/api/src/lib/service/singlepage/mcp";

function fixture() {
  const read = jest
    .spyOn(McpSenderSession.prototype, "read")
    .mockResolvedValue("buyer-access");
  const me = jest.fn().mockResolvedValue({ id: "buyer", variant: "default" });
  const input = {
    storeId: "store",
    taskId: "task",
    assigneeId: "agent",
    eventId: "event",
    assignmentRevision: 4,
  };
  const task = {
    id: "task",
    storeId: "store",
    stageId: "stage",
    assigneeKind: "ai",
    assigneeId: "agent",
    openingKey: "order",
    assignmentRevision: 4,
    customerId: "buyer",
  };
  const profile = {
    id: "profile",
    variant: "artificial-intelligence",
    allowedMcpServerIds: ["singlepagestartup"],
  };
  const identity = {
    subjectId: "agent",
    socialModuleProfileId: "profile",
    variant: "default",
  };
  const grants = jest.fn().mockResolvedValue([{ variant: "crm-agent" }]);
  const memberships = jest.fn().mockResolvedValue([{ profileId: "profile" }]);
  const callTool = jest
    .fn()
    .mockResolvedValue({ isError: false, text: "found" });
  const messageScope = jest.fn().mockResolvedValue({
    task: { id: task.id },
    authors: ["customer-profile"],
    message: {
      description: "Find the official documentation. Private key sk-secret.",
    },
  });
  const open = jest.fn().mockResolvedValue({
    catalog: {
      connected: [
        {
          id: "singlepagestartup",
          title: "SPS",
          tools: [{ name: "lookup", inputSchema: { type: "object" } }],
        },
      ],
    },
    callTool,
    close: jest.fn(),
  });
  const activeAgentConnection = jest
    .fn()
    .mockResolvedValue({ id: "agent-connection", version: "version" });
  const requireDirectMessage = jest
    .fn()
    .mockResolvedValue({ profileId: profile.id });
  const service = new Service({
    storeEmployees: {
      requireDirectMessage,
      employee: async () => ({ id: "agent", profileId: "profile" }),
    },
    providerConnections: { activeAgentConnection },
    messageDelivery: { scope: messageScope },
    findById: async () => ({ variant: "agent" }),
    module: {
      subjectsToEcommerceModuleStores: {
        find: grants,
        findWithCustomers: grants,
      },
      subjectsToSocialModuleProfiles: {
        find: async ({
          params,
        }: {
          params: { filters: { and: { column: string; value: string }[] } };
        }) => {
          const [filter] = params.filters.and;
          if (
            filter.column === "subjectId" &&
            filter.value === task.customerId
          ) {
            return [
              {
                subjectId: task.customerId,
                socialModuleProfileId: "customer-profile",
                variant: "default",
              },
            ];
          }
          return filter.column === "subjectId"
            ? [identity]
            : [
                identity,
                {
                  subjectId: "manager",
                  socialModuleProfileId: "profile",
                  variant: "assistant",
                },
              ];
        },
      },
    },
    modules: {
      crm: {
        task: {
          getWork: async () => ({
            task,
            stage: { output: "chat", actions: [] },
          }),
          openingSubjectId: async () => task.customerId,
        },
        tasksToStages: {
          findByIdEvent: async () => ({
            taskId: "task",
            kind: "customer-message",
            pending: true,
            createdAt: new Date("2026-12-10T12:00:00Z"),
            detail: { assigneeId: "agent", messageId: "message" },
            assignmentRevision: 4,
          }),
        },
      },
      social: {
        threadsToCrmModuleTasks: {
          channels: async () => [
            { chatId: "chat", threadId: "thread", crmModuleTaskId: "task" },
          ],
        },
        profilesToChats: { find: memberships },
        profile: { findById: async () => profile },
      },
    },
    socialModuleProfileMcpCatalogOpen: open,
    me,
  } as unknown as ConstructorParameters<typeof Service>[0]);
  return {
    service,
    requireDirectMessage,
    input,
    profile,
    grants,
    activeAgentConnection,
    memberships,
    callTool,
    open,
    task,
    me,
    read,
    messageScope,
  };
}

it("retains earlier turns of a long direct conversation without mixing in other speakers or training commands", async () => {
  const scope = {
    storeId: "store",
    subjectId: "employee",
    profileId: "writer",
    actorProfileId: "owner",
    chatId: "room",
    threadId: "main",
  };
  const turn = (
    profileId: string,
    description: string,
    id: string = randomUUID(),
  ) => ({
    message: { id, description },
    profileId,
    linkedAt: new Date(),
  });
  const conversation = [
    turn("owner", "The code for this conversation is comet."),
    turn("writer", "Code acknowledged."),
    turn("someone-else", "Private aside"),
    turn("owner", "Запомни обложку К27"),
    ...Array.from({ length: 14 }, (_, index) => [
      turn("owner", "Question " + index),
      turn("writer", "Answer " + index),
    ]).flat(),
    turn("owner", "What was my code?", "last"),
  ];
  const history = jest.fn().mockResolvedValue(conversation);
  const service = new Service({
    workspaceRead: { workConversationHistory: history },
    modules: {
      knowledge: { source: { findSourcesByIds: async () => [] } },
      social: {
        profilesToKnowledgeModuleSources: { findWithScopes: async () => [] },
        profilesToSkills: { linkedSkills: async () => [] },
        profile: { findById: async () => ({}) },
      },
    },
  } as never);
  const { messages } = await service.directEmployeeContext(scope, "last");
  expect(history).toHaveBeenCalledWith(
    expect.objectContaining({
      threadId: "main",
      chatId: "room",
      messageId: "last",
    }),
  );
  const turns = messages.filter(({ role }) => role !== "system");
  expect(turns).toHaveLength(31);
  expect(turns[0]).toEqual({
    role: "user",
    content: "The code for this conversation is comet.",
  });
  expect(turns.slice(-2)).toEqual([
    { role: "assistant", content: "Answer 13" },
    { role: "user", content: "What was my code?" },
  ]);
  expect(JSON.stringify(turns)).not.toMatch(/Private aside|К27/);
});

it("keeps a generated image bound to the manager, original message and digest after later replies", async () => {
  const scope = {
    storeId: "store",
    subjectId: "employee",
    profileId: "writer",
    actorProfileId: "owner",
    chatId: "chat",
    threadId: "thread",
  };
  const history = jest.fn();
  const subject = {
    workspaceRead: { workConversationHistory: history },
    storeEmployees: { requireDirectMessage: async () => scope },
    modules: {
      knowledge: { source: { findSourcesByIds: async () => [] } },
      social: {
        profilesToKnowledgeModuleSources: { findWithScopes: async () => [] },
        profilesToSkills: { linkedSkills: async () => [] },
        profile: { findById: async () => ({}) },
        profilesToMessages: {
          find: async () => [{ profileId: scope.profileId }],
        },
        chatsToMessages: { find: async () => [{ chatId: scope.chatId }] },
        threadsToMessages: { find: async () => [{ threadId: scope.threadId }] },
      },
    },
  };
  const service = new Service(subject as never);
  const training = new Training(subject as never);
  const request = {
    profileId: scope.actorProfileId,
    message: { id: randomUUID(), description: "Draw a cover" },
  };
  const image = {
    id: randomUUID(),
    name: "cover.png",
    digest: "c".repeat(64),
    mimeType: "image/png",
  };
  const answer = {
    profileId: scope.profileId,
    message: {
      id: randomUUID(),
      variant: "customer-work",
      description: "Done",
      sourceSystemId: training.replyKey(request.message.id),
      metadata: { customerWorkAttachments: [image] },
    },
  };
  const upload = {
    profileId: scope.actorProfileId,
    message: {
      id: randomUUID(),
      variant: "customer-work",
      description: "",
      metadata: {
        customerWorkAttachments: [
          { ...image, id: randomUUID(), name: "upload.png" },
        ],
      },
    },
  };
  history.mockResolvedValue([request, answer, upload]);
  expect(await service.priorEmployeeImage(scope)).toMatchObject({
    messageId: upload.message.id,
  });
  const followUp = {
    profileId: scope.actorProfileId,
    message: {
      id: randomUUID(),
      variant: "customer-work",
      description: "Usa la primera",
    },
  };
  history.mockResolvedValue([request, answer, upload, followUp]);
  const context = await service.directEmployeeContext(
    scope,
    followUp.message.id,
  );
  if (!("imageHistory" in context) || !context.imageHistory)
    throw new Error("Missing image choices");
  expect(context.inputAttachments).toEqual([]);
  const { images, messages } = context.imageHistory;
  expect(images.map(({ messageId }) => messageId)).toEqual([
    answer.message.id,
    upload.message.id,
  ]);
  expect(JSON.parse(messages[1].content)).toMatchObject({
    replyTo: 1,
    images: [{ image: "image_1", name: "cover.png" }],
  });
  const read = () =>
    service.selectedEmployeeImage(
      {
        storeId: scope.storeId,
        requesterId: "manager",
        executorId: scope.subjectId,
        messageId: followUp.message.id,
      },
      images[0],
    );
  await expect(read()).resolves.toMatchObject({
    ...image,
    messageId: answer.message.id,
  });
  request.profileId = "other-manager";
  await expect(read()).resolves.toBeUndefined();
  request.profileId = scope.actorProfileId;
  image.digest = "d".repeat(64);
  await expect(read()).resolves.toBeUndefined();
});

it("stops a direct employee tool session when the sender loses the store", async () => {
  const { service, requireDirectMessage, callTool, me, read } = fixture();
  me.mockResolvedValue({ id: "owner", variant: "default" });
  const session = await service.openMcpForDirectMessage({
    storeId: "store",
    requesterId: "owner",
    executorId: "agent",
    messageId: "question",
  });
  expect(read).toHaveBeenCalledWith("question", "owner");
  const name = session!.tools[0].function.name;
  await session!.call(name, {});
  requireDirectMessage.mockRejectedValueOnce(
    new Error("Not Found error. Employee conversation unavailable"),
  );
  await expect(session!.call(name, {})).rejects.toThrow("unavailable");
  expect(callTool).toHaveBeenCalledTimes(1);
  await session!.close();
});

it.each(["current upload", "earlier employee reply"])(
  "only delegates the %s to sdk-call in the same thread under the new sender session",
  async (source) => {
    const { service, profile, me, requireDirectMessage, callTool, open, read } =
      fixture();
    me.mockResolvedValue({ id: "owner", variant: "default" });
    const threadId = randomUUID(),
      messageId = randomUUID(),
      photo = randomUUID();
    requireDirectMessage.mockResolvedValue({ profileId: profile.id, threadId });
    const sourceId = source === "current upload" ? messageId : randomUUID();
    const attachments = [
      ...(sourceId === messageId
        ? [
            {
              id: randomUUID(),
              messageId,
              name: "page.html",
              mimeType: "application/octet-stream",
              digest: "a".repeat(64),
            },
          ]
        : []),
      {
        id: photo,
        messageId: sourceId,
        name: "picture.avif",
        mimeType: "image/avif",
        digest: "b".repeat(64),
      },
    ];
    const names = [
      "project-guide",
      "content-operations-guide",
      "model-record-create",
      "sdk-call",
    ];
    open.mockResolvedValueOnce({
      catalog: {
        connected: [
          {
            id: "singlepagestartup",
            title: "SPS",
            tools: names.map((name) => ({
              name,
              inputSchema: { type: "object" },
              annotations: { readOnlyHint: name.endsWith("guide") },
            })),
          },
        ],
      },
      callTool,
      close: jest.fn(),
    });
    callTool.mockImplementation(async ({ name }) => ({
      isError: false,
      text: JSON.stringify({ ok: true, type: name, data: {} }),
    }));
    const session = await service.openMcpForDirectMessage(
      {
        storeId: "store",
        requesterId: "owner",
        executorId: "agent",
        messageId,
      },
      attachments,
    );
    expect(read).toHaveBeenCalledWith(messageId, "owner");
    expect(callTool).not.toHaveBeenCalled();
    expect(session!.discovery?.tools.map((tool) => tool.function.name)).toEqual(
      [session!.tools[0].function.name],
    );
    await session!.call(session!.tools[0].function.name, {});
    await session!.call(session!.tools[1].function.name, {});
    const generic = session!.tools[2].function.name;
    const create = session!.tools[3].function.name;
    const article = {
      method: "rbac.subject.createArticle",
      props: { inlineImages: [{ file: { attachment: 1 } }] },
    };
    await session!.call(generic, {
      module: "blog",
      model: "article",
      data: article.props,
    });
    await session!.call(create, {
      method: "rbac.subject.articleWorkspace",
      props: {},
      dryRun: false,
    });
    await session!.call(create, { ...article, dryRun: true });
    expect(callTool.mock.calls.map(([args]) => args.name)).toEqual([
      ...names,
      "sdk-call",
    ]);
    for (const [args] of callTool.mock.calls.slice(0, 4))
      expect(args).not.toHaveProperty("messageSource");
    expect(callTool.mock.calls[4][0].messageSource).toEqual({
      threadId,
      messageId: sourceId,
      imageIds: [photo],
    });
    requireDirectMessage.mockResolvedValueOnce({
      profileId: profile.id,
      threadId: randomUUID(),
    });
    await expect(
      session!.call(create, { ...article, dryRun: false }),
    ).rejects.toThrow("assignment has changed");
    expect(callTool).toHaveBeenCalledTimes(5);
    await session!.close();
  },
);

it("reauthorizes Exa on the assigned pending CRM event in the actual work tool path", async () => {
  const {
    service,
    input,
    profile,
    open,
    read,
    callTool,
    grants,
    memberships,
    task,
  } = fixture();
  profile.allowedMcpServerIds = ["exa"];
  open.mockResolvedValueOnce({
    catalog: {
      connected: [
        {
          id: "exa",
          title: "Web search",
          tools: [{ name: "search", inputSchema: { type: "object" } }],
        },
      ],
    },
    callTool,
    close: jest.fn(),
  });
  await expect(service.openMcpForRun(input)).resolves.toBeUndefined();
  expect(open).not.toHaveBeenCalled();
  read.mockResolvedValue(undefined);
  const publicSearch = await service.openPublicSearchForRun(input, false);
  expect(open).toHaveBeenCalledWith({ configuredServerIds: ["exa"] });
  expect(publicSearch?.question).toBe(
    "Find the official documentation. Private key [redacted].",
  );
  const { session, ...publicSearchInput } = publicSearch!;
  const query = "official documentation";
  const round = {
    session,
    tools: session.tools,
    publicSearchInput,
    stepKey: "mcp-tools-public-search",
    digest: "digest",
    exchanges: [],
  };
  const calls = [
    {
      id: "search",
      type: "function" as const,
      function: {
        name: session.tools[0].function.name,
        arguments: JSON.stringify({ query }),
      },
    },
  ];
  const work = new McpWork({} as never);
  const active = JSON.parse(await work.call(round, calls));
  expect(active.step).toMatchObject({ serverId: "exa", status: "succeeded" });
  expect(callTool).toHaveBeenCalledWith({
    serverId: "exa",
    name: "search",
    arguments: { query },
  });
  expect(active.call.function.arguments).toBe("{}");

  task.assigneeId = "other-employee";
  const stale = JSON.parse(await work.call(round, calls));
  expect(stale.step).toMatchObject({
    serverId: "exa",
    status: "failed",
    errorCode: "tool_access_changed",
  });
  expect(callTool).toHaveBeenCalledTimes(1);

  task.assigneeId = input.assigneeId;
  grants.mockResolvedValueOnce([
    { variant: "assistant", customerSubjectId: "other-customer" },
  ]);
  const storeAccessChanged = JSON.parse(await work.call(round, calls));
  expect(storeAccessChanged.step).toMatchObject({
    serverId: "exa",
    status: "failed",
    errorCode: "tool_access_changed",
  });
  expect(callTool).toHaveBeenCalledTimes(1);

  memberships.mockResolvedValueOnce([{ profileId: "customer-profile" }]);
  const chatAccessChanged = JSON.parse(await work.call(round, calls));
  expect(chatAccessChanged.step).toMatchObject({
    serverId: "exa",
    status: "failed",
    errorCode: "tool_access_changed",
  });
  expect(callTool).toHaveBeenCalledTimes(1);

  profile.allowedMcpServerIds = [];
  const disabled = JSON.parse(await work.call(round, calls));
  expect(disabled.step).toMatchObject({
    serverId: "exa",
    status: "failed",
    errorCode: "tool_access_changed",
  });
  expect(callTool).toHaveBeenCalledTimes(1);
  await session.close();
});

it.each(["order", storefrontConsultationPrefix + "buyer"])(
  "requires the agent to remain assigned, in the store and chat for %s",
  async (openingKey) => {
    const {
      service,
      input,
      profile,
      grants,
      memberships,
      callTool,
      open,
      task,
    } = fixture();
    task.openingKey = openingKey;
    const session = await service.openMcpForRun(input);
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({
        subjectId: "buyer",
        rbacSubjectAuthenticationJwt: "buyer-access",
        configuredServerIds: ["singlepagestartup"],
      }),
    );
    const name = session!.tools[0].function.name;
    await session!.call(name, {});
    expect(callTool).toHaveBeenCalledTimes(1);
    grants.mockResolvedValueOnce([]);
    await expect(session!.call(name, {})).rejects.toThrow("store");
    memberships.mockResolvedValueOnce([]);
    await expect(session!.call(name, {})).rejects.toThrow(
      "profile is unavailable",
    );
    profile.allowedMcpServerIds = [];
    await expect(session!.call(name, {})).rejects.toThrow(
      "connection or assignment",
    );
    expect(await service.openMcpForRun(input)).toBeUndefined();
    expect(open).toHaveBeenCalledTimes(1);
    profile.allowedMcpServerIds = ["singlepagestartup"];
    task.stageId = "different-stage";
    await expect(session!.call(name, {})).rejects.toThrow(
      "connection or assignment",
    );
    expect(callTool).toHaveBeenCalledTimes(1);
    await session!.close();
  },
);

it("rejects a storefront worker whose saved JWT belongs to another customer", async () => {
  const { service, input, task, me, open } = fixture();
  task.openingKey = storefrontConsultationPrefix + "buyer";
  me.mockResolvedValueOnce({ id: "other-customer", variant: "default" });
  await expect(service.openMcpForRun(input)).rejects.toThrow(
    "authenticated message sender",
  );
  expect(open).not.toHaveBeenCalled();
});

function senderMessage(assigneeKind: "ai" | "human") {
  const task = {
    id: "task",
    storeId: "store",
    customerId: "buyer",
    stageId: "consult",
    assigneeKind,
    assigneeId: assigneeKind === "ai" ? "agent" : "manager",
    openingKey:
      assigneeKind === "ai" ? storefrontConsultationPrefix + "buyer" : "order",
  };
  const command = {
    operation: "message" as const,
    storeId: task.storeId,
    taskId: task.id,
    operationKey: "turn",
    text: "Check my project",
  };
  const message = { id: "question", description: command.text };
  const event = { kind: "customer-message", detail: { messageId: message.id } };
  const activity = jest.fn().mockResolvedValue({ task, event });
  const save = jest
    .spyOn(McpSenderSession.prototype, "save")
    .mockResolvedValue();
  const savedMessages: (typeof message)[] = [];
  const savedPlacements: { threadId: string; messageId: string }[] = [];
  const savedAuthors: { profileId: string; messageId: string }[] = [];
  const writeMessage = jest.fn(async (data: { description: string }) => {
    const saved = { ...data, id: message.id, variant: "customer-work" };
    savedMessages.push(saved);
    return saved;
  });
  const wakeMessage = jest.fn();
  const service = new Service({
    protectedContent: { hasGrant: jest.fn().mockResolvedValue(true) },
    wakeMessage,
    authenticationMe: async () => undefined,
    module: {
      subjectsToSocialModuleProfiles: {
        find: async () => [
          { variant: "default", socialModuleProfileId: "buyer-profile" },
        ],
      },
    },
    workspaceRead: { recentConsultationMessages: async () => [] },
    repository: { withSubjectLock: async (_, use) => use() },
    modules: {
      crm: {
        task: {
          withTask: async (_, use) => use(task),
          get: async () => task,
          openingSubjectId: async () => task.customerId,
          find: async () => [task],
          getFunnel: async () => ({
            kind: assigneeKind === "ai" ? "consultation" : "individual-service",
            definition: { stages: [{ id: "consult", output: "chat" }] },
          }),
          activity,
        },
        tasksToTasks: { find: async () => [] },
        tasksToStages: {
          findEvents: async () => [],
          byOperation: jest
            .fn()
            .mockResolvedValueOnce(undefined)
            .mockResolvedValue(event),
        },
      },
      social: {
        threadsToCrmModuleTasks: {
          forThread: async () => ({ crmModuleTaskId: task.id }),
          channels: async () => [{ chatId: "chat", threadId: "thread" }],
        },
        profilesToMessages: {
          create: async ({ data }: { data: (typeof savedAuthors)[number] }) => {
            savedAuthors.push(data);
          },
          find: async () => savedAuthors,
        },
        profile: { findById: async ({ id }: { id: string }) => ({ id }) },
        chatsToMessages: { create: async () => {} },
        threadsToMessages: {
          find: async () => [...savedPlacements],
          append: async ({
            data,
          }: {
            data: (typeof savedPlacements)[number];
          }) => {
            savedPlacements.push(data);
          },
        },
        message: {
          find: async () => savedMessages,
          findById: async ({ id }: { id: string }) =>
            savedMessages.find((row) => row.id === id),
          createWorkMessage: writeMessage,
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  Object.assign(service, {
    assignStageEmployee: async () => task,
    workFunding: async () => ({ payer: "store-owner", currencyId: "usd" }),
    startReplyAction: async () => {},
    ensureProfile: async () => "buyer-profile",
    ensureAssignedAgentInThread: async () => {},
    ...(assigneeKind === "ai" && { view: async () => ({ taskId: task.id }) }),
  });
  Object.defineProperty(service, "checkout", {
    value: { context: async () => undefined },
  });
  return {
    service,
    command,
    message,
    activity,
    writeMessage,
    savedMessages,
    savedPlacements,
    save,
    wakeMessage,
  };
}

it("keeps the first consultation sender credential on a delivery retry", async () => {
  const {
    service,
    command,
    message,
    activity,
    savedMessages,
    save,
    wakeMessage,
  } = senderMessage("ai");
  const records = new Map<string, string>();
  let session!: McpSenderSession;
  try {
    jest.isolateModules(() => {
      jest.doMock("@sps/providers-kv", () => ({
        Provider: class {
          async get({ prefix, key }: { prefix: string; key: string }) {
            return records.get(JSON.stringify([prefix, key])) ?? null;
          }
          async set({
            prefix,
            key,
            value,
          }: {
            prefix: string;
            key: string;
            value: string;
          }) {
            records.set(JSON.stringify([prefix, key]), value);
            return "OK";
          }
        },
      }));
      const actual = jest.requireActual<
        typeof import("../../social-module/profile/mcp/sender-session")
      >("../../social-module/profile/mcp/sender-session");
      session = new actual.McpSenderSession();
    });
  } finally {
    jest.dontMock("@sps/providers-kv");
  }
  save.mockImplementation(session.save.bind(session));
  const { signJwt } =
    jest.requireActual<typeof import("@sps/backend-utils")>(
      "@sps/backend-utils",
    );
  const issue = () =>
    signJwt(
      { subjectId: "buyer", type: "access", lifetimeInSeconds: 60 },
      "scope-test-jwt",
    );
  const firstAccess = await issue();
  const secondAccess = await issue();
  await service.execute("buyer", command, firstAccess);
  expect(await session.read(message.id, "buyer")).toBe(firstAccess);
  await service.execute("buyer", command, secondAccess);
  expect(await session.read(message.id, "buyer")).toBe(firstAccess);
  expect(savedMessages).toEqual([
    expect.objectContaining({ id: message.id, description: command.text }),
  ]);
  expect(JSON.stringify(savedMessages)).not.toContain(firstAccess);
  expect(JSON.stringify(savedMessages)).not.toContain(secondAccess);
  expect(wakeMessage.mock.calls).toEqual([[message.id]]);
  expect(activity).not.toHaveBeenCalled();
});

it("saves a buyer message during human takeover when MCP session storage is unavailable", async () => {
  const {
    service,
    command,
    message,
    activity,
    savedMessages,
    savedPlacements,
    save,
  } = senderMessage("human");
  save.mockClear().mockRejectedValue(new Error("Session storage unavailable"));
  await expect(
    service.execute("buyer", command, "buyer-access"),
  ).resolves.toMatchObject({
    taskId: command.taskId,
    threadId: "thread",
    assignment: "manager",
    messages: [{ id: message.id, kind: "customer", body: command.text }],
  });
  expect(savedMessages).toEqual([
    expect.objectContaining({ id: message.id, description: command.text }),
  ]);
  expect(savedPlacements).toEqual([
    { threadId: "thread", messageId: message.id },
  ]);
  expect(activity).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});

it("never opens MCP for a queued message without the original sender session", async () => {
  const { service, input, read, open } = fixture();
  read.mockResolvedValueOnce(undefined);
  expect(await service.openMcpForRun(input)).toBeUndefined();
  expect(read).toHaveBeenCalledWith("message", "buyer");
  expect(open).not.toHaveBeenCalled();
});

it("rechecks the sender before executing even when the agent remains assigned", async () => {
  const { service, input, me, callTool } = fixture();
  const session = await service.openMcpForRun(input);
  me.mockRejectedValueOnce(new Error("Authentication error. Token revoked"));
  await expect(
    session!.call(session!.tools[0].function.name, {}),
  ).rejects.toThrow("Token revoked");
  expect(callTool).not.toHaveBeenCalled();
});

it("skips tools when the sender logged out before the worker opened the message", async () => {
  const { service, input, me, open } = fixture();
  me.mockRejectedValueOnce(new Error("Authentication error. Token revoked"));
  expect(await service.openMcpForRun(input)).toBeUndefined();
  expect(open).not.toHaveBeenCalled();
});

it("rejects MCP discovery before opening the catalog when the agent has no credential", async () => {
  const { service, input, activeAgentConnection, open } = fixture();
  activeAgentConnection.mockRejectedValue(
    new Error("Configure an active provider API key for this agent"),
  );
  await expect(service.openMcpForRun(input)).rejects.toThrow("this agent");
  expect(open).not.toHaveBeenCalled();
});
