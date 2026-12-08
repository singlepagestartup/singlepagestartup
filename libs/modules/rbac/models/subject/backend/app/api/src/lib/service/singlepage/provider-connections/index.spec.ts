import { ProviderConnections } from ".";

interface IFind {
  params: {
    filters: { and: { column: string; method: string; value: unknown }[] };
  };
}

const filter = ({ params }: IFind, column: string) =>
  params.filters.and.find((entry) => entry.column === column)?.value;

const previousKey = process.env.OPEN_AI_API_KEY;

beforeAll(() => {
  process.env.OPEN_AI_API_KEY = "offline-provider-unit-key";
});

afterAll(() => {
  if (previousKey === undefined) {
    delete process.env.OPEN_AI_API_KEY;
  } else {
    process.env.OPEN_AI_API_KEY = previousKey;
  }
});

it.each([
  "store",
  "customer",
  "employee",
  "fixed-model",
  "consultation",
  "consultation-server",
])(
  "lists assigned models with shared favorite identities and actual capabilities for a %s-funded stage",
  async (payer) => {
    const model = "gpt-5.2-2025-12-11";
    const consultation = payer.startsWith("consultation");
    const usesAssignedModel = payer === "customer" || payer === "consultation";
    const routerModel = `openai/${model}`;
    const terms = {
      maxInputTokens: 1024,
      maxOutputTokens: 128,
      maxCostUsd: "0.5",
      inputUsdPerMillion: "2",
      outputUsdPerMillion: "4",
      settlementCurrency: "usd" as const,
      workMultiplier: "1",
      version: "v1",
    };
    const catalog = jest.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        data: [
          {
            id: "openai/gpt-5.2",
            canonical_slug: routerModel,
            reasoning: { supported_efforts: ["high", "none"] },
          },
        ],
      }),
    );
    const vault = { read: jest.fn() };
    const scopeForChat = jest.fn().mockResolvedValue({
      actorProfileId: "profile",
      storeId: "store",
      subjectId: "agent",
    });
    const taskLinks = jest.fn().mockResolvedValue({ crmModuleTaskId: "task" });
    const service = new ProviderConnections(
      {
        findById: jest.fn().mockResolvedValue({ variant: "agent" }),
        crmWorkspace: { employees: { scopeForChat } },
        customerWork: {
          workFunding: async () => ({
            payer: payer === "customer" ? "customer" : "store-owner",
          }),
        },
        module: {
          subjectsToEcommerceModuleStores: {
            find: jest.fn().mockResolvedValue([{ id: "grant" }]),
          },
          subjectsToSocialModuleProfiles: {
            find: jest.fn().mockResolvedValue([{ id: "profile-link" }]),
          },
          subjectsToIdentities: {
            providerAssignments: jest.fn(
              async (_store: string, query: { subjectId: string | null }) => {
                if (payer === "consultation-server") {
                  return [];
                }
                const personal = query.subjectId;
                return [
                  {
                    identityId: personal ? "direct" : "routed",
                    executorId: "executor",
                    model: personal ? model : routerModel,
                    terms,
                  },
                ];
              },
            ),
            providerConnections: jest.fn(
              async (_store: string, query: { identityId: string }) => [
                {
                  identityId: query.identityId,
                  ownerId: "owner",
                },
              ],
            ),
          },
          identity: {
            outboundProvider: jest.fn(async (id: string) => ({
              usage: "outbound_api",
              provider: id === "direct" ? "openai" : "openrouter",
            })),
          },
        },
        modules: {
          social: {
            chat: {
              findById: jest.fn().mockResolvedValue({
                variant:
                  payer === "employee" ? "store-employee" : "customer-work",
              }),
            },
            profilesToChats: {
              find: jest.fn().mockResolvedValue([{ id: "member" }]),
            },
            chatsToThreads: {
              find: jest.fn().mockResolvedValue([{ threadId: "thread" }]),
            },
            chatsToCrmModuleTasks: {
              forThread: taskLinks,
            },
          },
          crm: {
            task: {
              findById: jest.fn().mockResolvedValue({
                id: "task",
                storeId: "store",
                customerId: "buyer",
                status: "active",
                assigneeKind: "ai",
                assigneeId: "agent",
                stageId: "stage",
                ...(consultation && { offerId: "offer" }),
              }),
              getFunnel: jest.fn().mockResolvedValue({
                definition: {
                  stages: [
                    {
                      id: "stage",
                      output: "text",
                      ...(payer === "fixed-model" && {
                        provider: {
                          modelId: "gpt-6.2-astra",
                          reasoning: "medium",
                        },
                      }),
                    },
                  ],
                  workFunding: {
                    payer: payer === "customer" ? "customer" : "store-owner",
                  },
                },
              }),
            },
          },
        },
      } as never,
      vault as never,
    );

    try {
      const { groups, stageModelFixed, stageModelId, stageModelReasoning } =
        await service.chatModels("buyer", "profile", "chat", "thread");
      if (payer === "fixed-model") {
        expect(stageModelFixed).toBe(true);
        expect(stageModelId).toBe("gpt-6.2-astra");
        expect(stageModelReasoning).toBe("medium");
        expect(groups).toEqual([]);
        expect(vault.read).not.toHaveBeenCalled();
        return;
      }
      expect(stageModelFixed).toBeUndefined();
      const [group] = groups;
      expect(group.id).toBe("text");
      const expected = usesAssignedModel ? model : "gpt-6.2-astra";
      expect(group.models[0]).toMatchObject({
        id: expected,
        supportsReasoning: true,
        reasoning: {
          supportedEfforts: usesAssignedModel
            ? ["xhigh", "high", "medium", "low", "none"]
            : ["medium", "high"],
        },
      });
      if (usesAssignedModel) {
        expect(group.models.map(({ id }) => id)).toEqual([model]);
      } else {
        expect(group.models.map(({ id }) => id)).toEqual([
          "gpt-6.2-astra",
          "gpt-6.2-sol",
          "gpt-5.4-mini-2026-03-17",
          "gpt-4.1-mini",
        ]);
      }
      if (payer === "employee") {
        expect(taskLinks).not.toHaveBeenCalled();
        expect(scopeForChat).toHaveBeenCalledWith(
          "buyer",
          expect.objectContaining({ variant: "store-employee" }),
          "thread",
        );
        await expect(
          service.chatModels("buyer", "other-profile", "chat", "thread"),
        ).rejects.toThrow("outside this employee conversation");
      }
      expect(vault.read).not.toHaveBeenCalled();
      if (payer !== "customer") {
        expect(catalog).not.toHaveBeenCalled();
      }
    } finally {
      catalog.mockRestore();
    }
  },
);

it("requires an explicit payer when owner grants are ambiguous and rejects a revoked payer", async () => {
  const owners = new Set(["owner-a", "owner-b"]);
  const find = jest.fn(async (query: IFind) => {
    if (filter(query, "variant") !== "owner") {
      return [{ subjectId: "worker" }];
    }
    const subjectId = filter(query, "subjectId");
    return [...owners]
      .filter((id) => !subjectId || id === subjectId)
      .map((id) => ({ subjectId: id }));
  });
  const vault = { read: jest.fn() };
  const service = new ProviderConnections(
    {
      findById: jest.fn().mockResolvedValue({ variant: "agent" }),
      module: { subjectsToEcommerceModuleStores: { find } },
    } as never,
    vault as never,
  );
  await expect(
    service.resolveWork("store", "worker", "text", {
      payer: "store-owner",
    }),
  ).rejects.toThrow("Select the store owner");
  const scope = { payer: "store-owner" as const, preferredOwnerId: "owner-b" };
  await expect(
    service.resolveWork("store", "worker", "text", scope),
  ).resolves.toMatchObject({
    mode: "server",
    ownerId: "owner-b",
    provider: "openai",
    model: "gpt-6.2-astra",
    reasoning: "high",
    terms: {
      inputUsdPerMillion: "8",
      cachedInputUsdPerMillion: "0.40",
      outputUsdPerMillion: "40",
    },
  });
  await expect(
    service.resolveWork("store", "worker", "text", scope, {
      modelId: "gpt-6.2-sol",
    }),
  ).resolves.toMatchObject({
    ownerId: "owner-b",
    model: "gpt-6.2-sol",
    reasoning: "medium",
    terms: {
      inputUsdPerMillion: "2",
      cachedInputUsdPerMillion: "0.10",
      outputUsdPerMillion: "10",
    },
  });
  const { terms } = await service.resolveWork("store", "worker", "text", scope);
  const topup = {
    settlementCurrency: "usd" as const,
    workMultiplier: "1.5",
  };
  const quotes = service.selectableServerRates("text", { ...terms, ...topup });
  expect(quotes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        model: "gpt-5.4-mini-2026-03-17",
        cachedInputUsdPerMillion: "0.075",
      }),
      expect.objectContaining({
        model: "gpt-4.1-mini",
        cachedInputUsdPerMillion: "0.10",
      }),
    ]),
  );
  for (const { model, capability, provider, ...quoted } of quotes) {
    const actual = await service.resolveWork(
      "store",
      "worker",
      capability,
      scope,
      {
        provider,
        modelId: model,
      },
    );
    expect(quoted).toEqual({ ...actual.terms, ...topup });
  }
  const uncapped = service.selectableServerRates("text", {
    ...terms,
    ...topup,
    settlementPolicy: "actual-usd",
  });
  for (const quote of uncapped) {
    expect(quote.settlementPolicy).toBe("actual-usd");
    expect(quote).not.toHaveProperty("maxCostUsd");
  }
  await expect(
    service.resolveWork("store", "worker", "text", scope, {
      modelId: "gpt-6.2-astra",
      reasoning: "low",
    }),
  ).rejects.toThrow("reasoning effort is unavailable");
  owners.delete("owner-b");
  await expect(
    service.resolveWork("store", "worker", "text", scope),
  ).rejects.toThrow("Store ownership required");
  expect(vault.read).not.toHaveBeenCalled();
});

it.each(["assistant", "crm-agent"])(
  "resolves the chosen stage model for a store %s and rejects unavailable selections before reading credentials",
  async (grant) => {
    const terms = {
      maxInputTokens: 1000,
      maxOutputTokens: 128,
      maxCostUsd: "0.5",
      inputUsdPerMillion: "2",
      outputUsdPerMillion: "4",
      settlementCurrency: "usd" as const,
      workMultiplier: "1",
      version: "v1",
    };
    const personal = {
      identityId: "personal-key",
      executorId: "personal-subject",
      model: "gpt-4.1-mini",
      terms,
    };
    const fallback = {
      identityId: "store-key",
      executorId: "store-provider-subject",
      model: "gpt-5.2",
      terms,
    };
    const module = {
      subjectsToEcommerceModuleStores: {
        find: jest.fn(async (query: IFind) => {
          expect(filter(query, "ecommerceModuleStoreId")).toBe("store");
          const variants = filter(query, "variant");
          if (variants === "owner") {
            expect(filter(query, "subjectId")).toBe("owner");
            return [{ variant: "owner" }];
          }
          expect(filter(query, "subjectId")).toBe("agent");
          return Array.isArray(variants) && variants.includes(grant)
            ? [{ variant: grant }]
            : [];
        }),
      },
      subjectsToIdentities: {
        withProviderStoreLock: jest.fn(
          async (_storeId: string, run: () => Promise<unknown>) => run(),
        ),
        providerAssignments: jest.fn(
          async (
            _store: string,
            query: { capability: string; subjectId: string | null },
          ) => {
            if (query.capability !== "text") {
              return [];
            }
            return query.subjectId ? [personal] : [fallback];
          },
        ),
        providerConnections: jest.fn(
          async (
            _store: string,
            query: { identityId: string; subjectId: string },
          ) => [
            {
              id: query.identityId,
              identityId: query.identityId,
              subjectId: query.subjectId,
              ownerId: "owner",
              version: "rotated-version",
            },
          ],
        ),
      },
      identity: {
        outboundProvider: jest
          .fn()
          .mockResolvedValue({ usage: "outbound_api", provider: "openai" }),
      },
    };
    const vault = { read: jest.fn().mockResolvedValue("private-key") };
    const service = new ProviderConnections(
      {
        module,
        findById: jest.fn().mockResolvedValue({ variant: "agent" }),
      } as never,
      vault as never,
    );
    const dispatch = ["store", "agent", "text"] as const;
    await expect(
      service.resolve(...dispatch, { modelId: "auto" }),
    ).resolves.toMatchObject({
      model: personal.model,
      identityId: personal.identityId,
    });
    const selection = { modelId: fallback.model, reasoning: "high" } as const;
    const binding = await service.resolve(...dispatch, selection);
    expect(binding).toMatchObject({
      model: fallback.model,
      identityId: fallback.identityId,
    });
    await expect(
      service.resolveWork(...dispatch, { payer: "customer" }, selection),
    ).rejects.toThrow("unavailable for this stage");
    const workBinding = await service.resolveWork(
      ...dispatch,
      { payer: "customer", stage: { output: "chat", provider: selection } },
      selection,
    );
    expect(workBinding).toMatchObject({
      model: fallback.model,
      identityId: fallback.identityId,
      reasoning: "high",
    });
    await expect(
      service.resolve(...dispatch, { ...selection, defaultOnly: true }),
    ).rejects.toThrow("unavailable for this stage");
    await expect(
      service.resolve("store", "agent", "image", { modelId: fallback.model }),
    ).rejects.toThrow("unavailable for this stage");
    await expect(
      service.resolve("store", "agent", "image", selection),
    ).rejects.toThrow("Reasoning effort requires a selected text model");
    await expect(
      service.resolve(...dispatch, { modelId: "auto", reasoning: "high" }),
    ).rejects.toThrow("Reasoning effort requires a selected text model");
    await expect(
      service.resolve(...dispatch, {
        modelId: personal.model,
        reasoning: "high",
      }),
    ).rejects.toThrow("reasoning effort is unavailable for this model");
    await expect(
      service.credential(...dispatch, binding, {
        ...selection,
        reasoning: "max",
      }),
    ).rejects.toThrow("reasoning effort is unavailable for this model");
    await expect(
      service.credential(
        ...dispatch,
        { ...binding, version: "revoked-version" },
        selection,
      ),
    ).rejects.toThrow("credential changed");
    expect(vault.read).not.toHaveBeenCalled();
    await expect(
      service.credential(...dispatch, binding, selection),
    ).resolves.toBe("private-key");
    await expect(
      service.workCredential(...dispatch, workBinding, selection),
    ).resolves.toBe("private-key");
    expect(vault.read).toHaveBeenCalledWith(
      expect.objectContaining({
        storeId: "store",
        identityId: fallback.identityId,
        version: "rotated-version",
      }),
    );
  },
);

it("lists each eligible agent for the owner and denies ineligible subjects before looking up provider assignments", async () => {
  const storeId = "store";
  const agent = { id: "agent", slug: "store-agent", variant: "agent" };
  const assistant = {
    id: "assistant",
    slug: "personal-assistant",
    variant: "agent",
  };
  const manager = { id: "manager", variant: "default" };
  const foreign = { id: "foreign", variant: "agent" };
  const human = { id: "human", variant: "default" };
  const subjects = [agent, assistant, manager, foreign, human];
  const grants = [
    { subjectId: "owner", storeId, variant: "owner" },
    { subjectId: manager.id, storeId, variant: "crm-manager" },
    { subjectId: agent.id, storeId, variant: "crm-agent" },
    { subjectId: agent.id, storeId, variant: "assistant" },
    { subjectId: assistant.id, storeId, variant: "assistant" },
    { subjectId: human.id, storeId, variant: "crm-agent" },
    { subjectId: foreign.id, storeId: "another-store", variant: "crm-agent" },
  ];
  const assignments = jest.fn().mockResolvedValue([]);
  const connections = jest.fn().mockResolvedValue([]);
  const employeeName = "Редактор каталога";
  const profile = { id: "employee-profile", adminTitle: employeeName };
  const agentProfile = jest.fn(async (id: string) =>
    id === agent.id ? profile : undefined,
  );
  const vault = { read: jest.fn() };
  const service = new ProviderConnections(
    {
      crmWorkspace: {
        employees: {
          agentProfile,
          name: (profile: { adminTitle: string }) => profile.adminTitle,
        },
      },
      module: {
        subjectsToBillingModuleTransactions: {
          history: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
        },
        subjectsToEcommerceModuleStores: {
          find: jest.fn(async (query: IFind) => {
            const store = filter(query, "ecommerceModuleStoreId");
            const subject = filter(query, "subjectId");
            const variants = filter(query, "variant");
            return grants.filter(
              (grant) =>
                grant.storeId === store &&
                (!subject || grant.subjectId === subject) &&
                (Array.isArray(variants)
                  ? variants.includes(grant.variant)
                  : variants === grant.variant),
            );
          }),
        },
        subjectsToIdentities: {
          providerAssignments: assignments,
          providerConnections: connections,
        },
      },
      findById: jest.fn(async ({ id }: { id: string }) =>
        subjects.find((subject) => subject.id === id),
      ),
    } as never,
    vault as never,
  );
  await expect(service.list(manager.id, storeId)).rejects.toThrow(
    "Store ownership required",
  );
  expect(connections).not.toHaveBeenCalled();
  for (const { id } of [manager, foreign, human]) {
    await expect(service.resolve(storeId, id, "text")).rejects.toThrow(
      "does not belong to the store",
    );
  }
  expect(assignments).not.toHaveBeenCalled();
  expect(vault.read).not.toHaveBeenCalled();
  const settings = await service.list("owner", storeId);
  expect(settings.assistants).toEqual([
    { id: agent.id, label: employeeName },
    { id: assistant.id, label: assistant.slug },
  ]);
  expect(agentProfile.mock.calls).toEqual([[agent.id], [assistant.id]]);
});

it("uses USD directly for the store's USD wallet", async () => {
  const findById = jest.fn(async ({ id }) => ({
    id,
    slug: id === "local-wallet" ? "usd" : "token",
  }));
  const service = new ProviderConnections({
    findById: jest.fn().mockResolvedValue({ variant: "agent" }),
    module: {
      subjectsToEcommerceModuleStores: {
        find: jest.fn().mockResolvedValue([{ subjectId: "owner" }]),
      },
    },
    modules: { billing: { currency: { findById } }, ecommerce: {} },
  } as never);
  const binding = async (currencyId: string) =>
    service.resolveWork(
      "store",
      "worker",
      "text",
      service.workScope(
        { customerId: "buyer" },
        {},
        { payer: "store-owner", currencyId },
      ),
    );
  expect((await binding("local-wallet")).terms).toMatchObject({
    settlementCurrency: "usd",
  });
  await expect(binding("other")).rejects.toThrow("no settlement rate");
});

it.each(["openrouter", "openai"] as const)(
  "uses the assigned %s credential and actual USD for a store consultation",
  async (provider) => {
    const terms = {
      maxInputTokens: 1024,
      maxOutputTokens: 128,
      maxCostUsd: "0.5",
      inputUsdPerMillion: "2",
      outputUsdPerMillion: "4",
      settlementCurrency: "usd",
      workMultiplier: "1.5",
      version: "v1",
    };
    const providerAssignments = jest
      .fn()
      .mockResolvedValue([
        {
          identityId: "identity",
          executorId: "credential-owner",
          model: "selected",
          terms,
        },
      ]);
    const vault = { read: jest.fn().mockResolvedValue("assigned-credential") };
    const service = new ProviderConnections(
      {
        findById: jest.fn().mockResolvedValue({ variant: "agent" }),
        module: {
          subjectsToEcommerceModuleStores: {
            find: jest.fn().mockResolvedValue([{ subjectId: "owner" }]),
          },
          subjectsToIdentities: {
            providerAssignments,
            providerConnections: jest
              .fn()
              .mockResolvedValue([
                {
                  id: "connection",
                  identityId: "identity",
                  ownerId: "owner",
                  subjectId: "credential-owner",
                  version: "version",
                },
              ]),
            withProviderStoreLock: async (
              _id: string,
              operation: () => unknown,
            ) => operation(),
          },
          identity: {
            outboundProvider: async () => ({ provider, usage: "outbound_api" }),
          },
        },
        modules: {
          billing: { currency: { findById: async () => ({ slug: "usd" }) } },
        },
      } as never,
      vault as never,
    );
    const task = { customerId: "buyer", offerId: "offer" };
    const stage = { output: "chat" as const };
    const funding = { payer: "store-owner" as const, currencyId: "wallet-usd" };
    const scope = service.workScope(task, stage, funding);
    const binding = await service.resolveWork("store", "agent", "text", scope);
    expect(binding).toMatchObject({
      mode: "identity",
      provider,
      model: "selected",
      settlementPolicy: "actual-usd",
      terms,
    });
    await expect(
      service.workCredential("store", "agent", "text", binding),
    ).resolves.toBe("assigned-credential");
    expect(
      service.workScope(
        { ...task, openingKey: "store-employee-training:example" },
        stage,
        funding,
      ),
    ).toMatchObject({ preferredOwnerId: task.customerId });
    expect(
      service.workScope(
        { ...task, openingKey: "store-employee-training:example" },
        stage,
        funding,
      ),
    ).not.toHaveProperty("preferAssignedProvider");
    expect(
      service.workScope({ ...task, orderId: "order" }, stage, funding),
    ).not.toHaveProperty("preferAssignedProvider");

    providerAssignments.mockResolvedValue([]);
    await expect(
      service.resolveWork("store", "agent", "text", scope),
    ).resolves.toMatchObject({
      mode: "server",
      provider: "openai",
      model: "gpt-6.2-astra",
    });
  },
);

const adminActorId = "00000000-0000-4000-8000-000000000001";
const adminStoreId = "00000000-0000-4000-8000-000000000002";
const connectionId = "00000000-0000-4000-8000-000000000003";
const connectedIdentityId = "00000000-0000-4000-8000-000000000004";
const assignmentId = "00000000-0000-4000-8000-000000000005";

function setupAssociationCommands() {
  const removeProviderAssignment = jest
    .fn()
    .mockResolvedValue({ id: assignmentId });
  const providerConnections = jest.fn().mockResolvedValue([
    {
      id: connectionId,
      identityId: connectedIdentityId,
      storeId: adminStoreId,
      ownerId: adminActorId,
      active: true,
    },
  ]);
  const providerAssignments = jest.fn().mockResolvedValue([
    { id: assignmentId, identityId: connectedIdentityId },
    {
      id: "another-assignment",
      identityId: "another-identity",
    },
  ]);
  const action = jest.fn().mockResolvedValue({ id: "audit-action" });
  const setProviderAssignment = jest.fn();
  const storeOwners = jest.fn().mockResolvedValue([{ id: "owner-grant" }]);
  const subject = {
    module: {
      subjectsToEcommerceModuleStores: { find: storeOwners },
      subjectsToIdentities: {
        withProviderStoreLock: jest.fn(
          async (_storeId: string, run: () => Promise<unknown>) => run(),
        ),
        removeProviderAssignment,
        providerConnections,
        providerAssignments,
        setProviderAssignment,
      },
      identity: { outboundProvider: async () => ({ provider: "openai" }) },
      action: { create: action },
      subjectsToActions: { create: jest.fn() },
    },
  };
  return {
    service: new ProviderConnections(subject as any),
    removeProviderAssignment,
    providerConnections,
    providerAssignments,
    setProviderAssignment,
    storeOwners,
    action,
  };
}

it("returns only the caller's connection assignments in the association editor", async () => {
  const { service, providerConnections } = setupAssociationCommands();

  const data = await service.associations(adminActorId, adminStoreId);

  expect(providerConnections).toHaveBeenCalledWith(adminStoreId, {
    ownerId: adminActorId,
  });
  expect(data.assignments).toEqual([
    { id: assignmentId, identityId: connectedIdentityId },
  ]);
  expect(data.connections[0]).toMatchObject({
    id: connectionId,
    provider: "openai",
  });
  expect(data.connections[0]).not.toHaveProperty("secret");
});

it("removes a grant through its connection and audits the affected record", async () => {
  const { service, removeProviderAssignment, action } =
    setupAssociationCommands();
  const command = {
    operation: "remove-assignment",
    storeId: adminStoreId,
    connectionId,
    assignmentId,
  } as const;

  await expect(service.change(adminActorId, command)).resolves.toEqual({
    id: assignmentId,
  });
  expect(removeProviderAssignment).toHaveBeenCalledWith(
    adminStoreId,
    assignmentId,
    connectedIdentityId,
  );
  expect(action).toHaveBeenCalledWith({
    data: {
      variant: "provider-connection",
      payload: {
        operation: "remove-assignment",
        recordId: assignmentId,
        actorId: adminActorId,
        storeId: adminStoreId,
        connectionId,
      },
    },
  });
});

it("rejects association commands when the caller does not own the connection", async () => {
  const { service, removeProviderAssignment, providerConnections } =
    setupAssociationCommands();
  providerConnections.mockResolvedValue([
    {
      id: connectionId,
      storeId: adminStoreId,
      ownerId: "another-owner",
      identityId: connectedIdentityId,
    },
  ]);
  await expect(
    service.change(adminActorId, {
      operation: "remove-assignment",
      storeId: adminStoreId,
      connectionId,
      assignmentId,
    }),
  ).rejects.toThrow("Not found");
  expect(removeProviderAssignment).not.toHaveBeenCalled();
});

it("rejects a stale edit after an assignment moves to another connection", async () => {
  const { service, setProviderAssignment } = setupAssociationCommands();
  setProviderAssignment.mockResolvedValue(undefined);
  await expect(
    service.change(adminActorId, {
      operation: "assign-default",
      storeId: adminStoreId,
      connectionId,
      expectedAssignment: { id: assignmentId, identityId: connectedIdentityId },
      capability: "text",
      model: "openai/model",
      terms: {
        maxInputTokens: 1024,
        maxOutputTokens: 128,
        maxCostUsd: "0.5",
        inputUsdPerMillion: "2",
        outputUsdPerMillion: "4",
        settlementCurrency: "usd",
        workMultiplier: "1",
        version: "v1",
      },
    }),
  ).rejects.toThrow("Provider assignment changed");
  expect(setProviderAssignment).toHaveBeenCalledWith(
    expect.objectContaining({ identityId: connectedIdentityId }),
    { id: assignmentId, identityId: connectedIdentityId },
  );
});
