import { McpSenderSession } from "../../social-module/profile/mcp/sender-session";
jest.mock("../../social-module/profile/mcp/sender-session");
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "scope-test-jwt",
}));

import { Service } from "./index";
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
  const service = new Service({
    crmWorkspace: {
      employees: {
        employee: async () => ({ id: "agent", profileId: "profile" }),
      },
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
          params: { filters: { and: { column: string }[] } };
        }) =>
          params.filters.and[0].column === "subjectId"
            ? [identity]
            : [
                identity,
                {
                  subjectId: "manager",
                  socialModuleProfileId: "profile",
                  variant: "assistant",
                },
              ],
      },
    },
    modules: {
      crm: {
        task: {
          getWork: async () => ({
            task,
            stage: { output: "chat", actions: [] },
          }),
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
        chatsToCrmModuleTasks: {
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

it("reauthorizes Exa on the assigned pending CRM event in the actual work tool path", async () => {
  const { service, input, profile, open, read, callTool, messageScope, task } =
    fixture();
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
  const privateService = service as unknown as {
    customerProfiles: () => Promise<Set<string>>;
  };
  jest
    .spyOn(privateService, "customerProfiles")
    .mockResolvedValue(new Set(["customer-profile"]));
  await expect(service.openMcpForRun(input)).resolves.toBeUndefined();
  const publicSearch = await service.openPublicSearchForRun(input, false);
  expect(open).toHaveBeenCalledWith({ configuredServerIds: ["exa"] });
  expect(read).not.toHaveBeenCalled();
  expect(publicSearch?.question).toBe(
    "Find the official documentation. Private key [redacted].",
  );
  expect(messageScope).toHaveBeenCalledWith("message");
  const { session, ...publicSearchInput } = publicSearch!;
  const query = "official documentation";
  const round = {
    session,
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
  const writeMessage = jest.fn().mockResolvedValue(message);
  const wakeMessage = jest.fn();
  const service = new Service({
    wakeMessage,
    repository: {
      recentConsultationMessages: async () => [],
      withSubjectLock: async (_, use) => use(),
    },
    modules: {
      crm: {
        task: {
          withTask: async (_, use) => use(task),
          find: async () => [task],
          getFunnel: async () => ({
            kind: assigneeKind === "ai" ? "consultation" : "individual-service",
            definition: { stages: [{ id: "consult", output: "chat" }] },
          }),
          activity,
        },
        tasksToStages: {
          findEvents: async () => [],
          byOperation: jest
            .fn()
            .mockResolvedValueOnce(undefined)
            .mockResolvedValue(event),
        },
      },
      social: {
        chatsToCrmModuleTasks: {
          forThread: async () => ({ crmModuleTaskId: task.id }),
          channels: async () => [{ chatId: "chat", threadId: "thread" }],
        },
        threadsToMessages: { find: async () => [{ messageId: message.id }] },
        message: {
          find: async () => (writeMessage.mock.calls.length ? [message] : []),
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
    writeMessage,
    view: async () => ({ taskId: task.id }),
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
    writeMessage,
    save,
    wakeMessage,
  } = senderMessage("ai");
  await service.execute("buyer", command, "first-access");
  await service.execute("buyer", command, "second-access");
  expect(save.mock.calls).toEqual([[message.id, "buyer", "first-access"]]);
  expect(wakeMessage.mock.calls).toEqual([[message.id]]);
  expect(activity).not.toHaveBeenCalled();
  expect(JSON.stringify(writeMessage.mock.calls)).not.toContain("first-access");
});

it("saves a buyer message during human takeover when MCP session storage is unavailable", async () => {
  const { service, command, message, activity, writeMessage, save } =
    senderMessage("human");
  save.mockClear().mockRejectedValue(new Error("Session storage unavailable"));
  await expect(
    service.execute("buyer", command, "buyer-access"),
  ).resolves.toEqual({
    taskId: command.taskId,
  });
  expect(writeMessage).toHaveBeenCalledTimes(1);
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
