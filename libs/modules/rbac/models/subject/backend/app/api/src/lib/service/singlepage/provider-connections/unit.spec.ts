import { ProviderConnections } from ".";
import {
  openAIWorkModelIds,
  workContextLimits,
  providerModelDisplayName,
} from "@sps/shared-utils";

it.each([
  ["openai", "gpt-6.2-astra", undefined, 1000000, 922000],
  ["openai", "gpt-5.4-mini-2026-03-17", undefined, 400000, 272000],
  ["openai", "gpt-4o", undefined, 128000, 125952],
  ["openai", "gpt-4.1", undefined, 1000000, 997952],
  ["openai", "gpt-6.2-astra", 4096, 1000000, 4096],
  ["openrouter", "unknown", 8192, 10240, 8192],
] as const)(
  "reserves output and respects %s %s input limits (configured %s)",
  (provider, model, configured, window, input) => {
    expect(workContextLimits(provider, model, 2048, configured)).toEqual({
      window,
      input,
    });
  },
);

interface IFind {
  params: {
    filters: { and: { column: string; method: string; value: unknown }[] };
  };
}

const filter = ({ params }: IFind, column: string) =>
  params.filters.and.find((entry) => entry.column === column)?.value;

const managedIdentity = {
  id: "connection",
  identityId: "employee-identity",
  subjectId: "worker",
  active: true,
  version: "version",
  externalAccount: "openai",
};
const provisioned = () => ({
  providerConnection: jest.fn().mockResolvedValue(managedIdentity),
  withProviderSubjectLock: async (_id: string, operation: () => unknown) =>
    operation(),
});

it("selects Whisper for Knowledge timestamps and keeps the paid transcription model for ordinary speech", async () => {
  const links = provisioned();
  const providers = new ProviderConnections({
    findById: async () => ({ variant: "agent" }),
    module: {
      subjectsToEcommerceModuleStores: { find: async () => [{}] },
      subjectsToIdentities: links,
      identity: { outboundProvider: async () => ({ provider: "openai" }) },
    },
  } as never);
  const timestamped = () =>
    providers.resolve(
      "store",
      "worker",
      "transcription",
      undefined,
      "knowledge-material",
    );
  await expect(timestamped()).resolves.toMatchObject({ model: "whisper-1" });
  const ordinary = await providers.resolve("store", "worker", "transcription");
  expect(ordinary.model).toBe("gpt-transcribe");
  links.providerConnection.mockResolvedValue({
    ...managedIdentity,
    models: [
      {
        capability: "transcription",
        model: ordinary.model,
        terms: {
          ...ordinary.terms,
          settlementCurrency: "usd",
        },
      },
    ],
  });
  await expect(timestamped()).rejects.toThrow("segment timestamps");
});

it("offers the supported OpenAI catalog and pins the rates for the chosen operation", async () => {
  const providers = new ProviderConnections({
    findById: async () => ({ variant: "agent" }),
    module: {
      subjectsToEcommerceModuleStores: { find: async () => [{}] },
      subjectsToIdentities: provisioned(),
      identity: { outboundProvider: async () => ({ provider: "openai" }) },
    },
  } as never);
  await expect(
    providers.stageModels("store", "worker", "image"),
  ).resolves.toEqual(openAIWorkModelIds("image"));
  await expect(
    providers.resolve("store", "worker", "image"),
  ).resolves.toMatchObject({
    model: "gpt-image-2.5-flare-2026-09-08",
  });
  await expect(
    providers.resolve("store", "worker", "image", {
      modelId: "gpt-image-2.6-sunburst",
    }),
  ).resolves.toMatchObject({
    model: "gpt-image-2.6-sunburst",
    terms: { inputUsdPerMillion: "8", outputUsdPerMillion: "30" },
  });
  await expect(
    providers.resolve("store", "worker", "text", {
      modelId: "gpt-6.3-astra",
      reasoning: "high",
    }),
  ).resolves.toMatchObject({
    model: "gpt-6.3-astra",
    terms: {
      inputUsdPerMillion: "8",
      outputUsdPerMillion: "40",
      maxInputTokens: 922000,
      cachedInputUsdPerMillion: "0.40",
      cacheWriteUsdPerMillion: "10",
    },
  });
  await expect(
    providers.resolve("store", "worker", "text", { modelId: "gpt-6-luna" }),
  ).resolves.toMatchObject({ terms: { outputUsdPerMillion: "0.50" } });
  await expect(
    providers.resolve("store", "worker", "decision", { modelId: "gpt-6-luna" }),
  ).resolves.toMatchObject({ terms: { outputUsdPerMillion: "0" } });
  await expect(
    providers.resolve("store", "worker", "text", {
      modelId: "gpt-image-2.6-sunburst",
    }),
  ).rejects.toThrow("unavailable for this stage");
});

it("offers deprecated models through the day before their published shutdown", () => {
  const before = new Date("2026-12-10T23:59:59Z");
  const after = new Date("2026-12-11T00:00:00Z");
  const supportedText = openAIWorkModelIds("text", before);
  expect(supportedText).toEqual(
    expect.arrayContaining([
      "gpt-4.1",
      "gpt-4o",
      "gpt-5.1",
      "gpt-5",
      "gpt-5-mini",
      "gpt-5-nano",
    ]),
  );
  expect(openAIWorkModelIds("text", after)).not.toContain("gpt-5-nano");
  expect(openAIWorkModelIds("text", after)).toContain("gpt-5.1");
  const supportedImages = openAIWorkModelIds("image", before);
  expect(supportedImages).toContain("gpt-image-2-2026-04-21");
  expect(supportedImages).not.toContain("gpt-image-1.5");
  expect(supportedImages).not.toContain("gpt-image-1-mini");
  expect(
    openAIWorkModelIds("image", new Date("2027-02-10T00:00:00Z")),
  ).not.toContain("gpt-image-2");
  expect(providerModelDisplayName("openai/gpt-image-2.6-sunburst")).toBe(
    "GPT-Image-2.6 Sunburst",
  );
});

it.each([
  "store",
  "customer",
  "employee",
  "fixed-model",
  "consultation",
  "published-models",
])(
  "lists assigned models with shared favorite identities and actual capabilities for a %s-funded stage",
  async (payer) => {
    const model = "gpt-5.2-2025-12-11";
    const consultation = payer.startsWith("consultation");
    const usesAssignedModel = payer !== "published-models";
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
    const credentialForDispatch = jest.fn();
    const scopeForChat = jest.fn().mockResolvedValue({
      actorProfileId: "profile",
      storeId: "store",
      subjectId: "agent",
    });
    const taskLinks = jest.fn().mockResolvedValue({ crmModuleTaskId: "task" });
    const service = new ProviderConnections({
      findById: jest.fn().mockResolvedValue({ variant: "agent" }),
      storeEmployees: { scopeForChat },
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
          providerConnection: jest.fn(async (subjectId: string) => ({
            ...managedIdentity,
            subjectId,
            identityId: "direct",
            models: usesAssignedModel
              ? [{ capability: "text", model, terms }]
              : [],
          })),
        },
        identity: {
          credentialForDispatch,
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
          threadsToCrmModuleTasks: {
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
    } as never);

    try {
      const { groups, stageModelFixed, stageModelId, stageModelReasoning } =
        await service.chatModels("buyer", "profile", "chat", "thread");
      if (payer === "fixed-model") {
        expect(stageModelFixed).toBe(true);
        expect(stageModelId).toBe("gpt-6.2-astra");
        expect(stageModelReasoning).toBe("medium");
        expect(groups).toEqual([]);
        expect(credentialForDispatch).not.toHaveBeenCalled();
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
        expect(group.models.map(({ id }) => id)).toEqual(
          openAIWorkModelIds("text"),
        );
      }
      if (payer === "employee") {
        expect(groups.find(({ id }) => id === "image")?.models).toContainEqual(
          expect.objectContaining({
            id: "gpt-image-2.5-flare-2026-09-08",
            outputModalities: ["image"],
            supportsReasoning: false,
          }),
        );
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
      expect(credentialForDispatch).not.toHaveBeenCalled();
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
      .map((id) => ({
        subjectId: id,
        ecommerceModuleStoreId: "store",
        variant: "owner",
      }));
  });
  const credentialForDispatch = jest.fn();
  const service = new ProviderConnections({
    findById: jest.fn().mockResolvedValue({ variant: "agent" }),
    module: {
      subjectsToEcommerceModuleStores: { find },
      subjectsToIdentities: provisioned(),
      identity: {
        credentialForDispatch,
        outboundProvider: async () => ({ provider: "openai" }),
      },
    },
  } as never);
  await expect(
    service.resolveWork("store", "worker", "text", {
      payer: "store-owner",
    }),
  ).rejects.toThrow("Select the store owner");
  const scope = { payer: "store-owner" as const, preferredOwnerId: "owner-b" };
  await expect(
    service.resolveWork("store", "worker", "text", scope),
  ).resolves.toMatchObject({
    mode: "identity",
    ownerId: "owner-b",
    provider: "openai",
    model: "gpt-6.2-astra",
    reasoning: "high",
    terms: {
      maxInputTokens: 922000,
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
  await expect(
    service.resolveWork("store", "worker", "decision", scope),
  ).resolves.toMatchObject({
    model: "gpt-6-luna",
    terms: {
      inputUsdPerMillion: "0.10",
      cachedInputUsdPerMillion: "0.01",
      cacheWriteUsdPerMillion: "0.125",
      outputUsdPerMillion: "0",
    },
  });
  const stage = {
    provider: { modelId: "gpt-6.2-astra" },
    decisionModelId: "gpt-6-luna",
  };
  for (const [capability, model, inputRate] of [
    ["text", stage.provider.modelId, "8"],
    ["decision", stage.decisionModelId, "0.10"],
  ] as const) {
    await expect(
      service.resolveWork("store", "worker", capability, { ...scope, stage }),
    ).resolves.toMatchObject({
      mode: "identity",
      identityId: managedIdentity.identityId,
      model,
      terms: { inputUsdPerMillion: inputRate },
    });
    await expect(
      service.stageRates("store", "worker", capability, {}, { modelId: model }),
    ).resolves.toMatchObject([
      { capability, model, inputUsdPerMillion: inputRate },
    ]);
  }
  const topup = {
    settlementCurrency: "usd" as const,
    workMultiplier: "1.5",
  };
  const quotes = await service.stageRates("store", "worker", "text", topup);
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
  expect(credentialForDispatch).not.toHaveBeenCalled();
});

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

  const connections = jest.fn().mockResolvedValue(undefined);
  const employeeName = "Редактор каталога";
  const profile = { id: "employee-profile", adminTitle: employeeName };
  const agentProfile = jest.fn(async (id: string) =>
    id === agent.id ? profile : undefined,
  );
  const credentialForDispatch = jest.fn();
  const service = new ProviderConnections({
    storeEmployees: {
      agentProfile,
      name: (profile: { adminTitle: string }) => profile.adminTitle,
    },
    module: {
      identity: {
        credentialForDispatch,
        outboundProvider: async () => ({ provider: "openai" }),
      },
      subjectsToBillingModuleTransactions: {
        history: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
      },
      subjectsToEcommerceModuleStores: {
        find: jest.fn(async (query: IFind) => {
          const store = filter(query, "ecommerceModuleStoreId");
          const subject = filter(query, "subjectId");
          const variants = filter(query, "variant");
          return grants
            .filter(
              (grant) =>
                (!store || grant.storeId === store) &&
                (!subject ||
                  (Array.isArray(subject)
                    ? subject.includes(grant.subjectId)
                    : grant.subjectId === subject)) &&
                (Array.isArray(variants)
                  ? variants.includes(grant.variant)
                  : !variants || variants === grant.variant),
            )
            .map((row) => ({ ...row, ecommerceModuleStoreId: row.storeId }));
        }),
      },
      subjectsToIdentities: {
        providerConnection: connections,
      },
    },
    findById: jest.fn(async ({ id }: { id: string }) =>
      subjects.find((subject) => subject.id === id),
    ),
  } as never);
  await expect(service.list(manager.id, storeId)).rejects.toThrow(
    "Store ownership required",
  );
  expect(connections).not.toHaveBeenCalled();
  for (const { id } of [manager, foreign, human]) {
    await expect(
      service.resolveWork(storeId, id, "text", { payer: "store-owner" }),
    ).rejects.toThrow("does not belong to the store");
  }
  expect(connections).not.toHaveBeenCalled();
  expect(credentialForDispatch).not.toHaveBeenCalled();
  const settings = await service.list("owner", storeId);
  expect(settings.assistants).toEqual([
    { id: agent.id, label: employeeName },
    { id: assistant.id, label: assistant.slug },
  ]);
  expect(settings.connections).toEqual([]);
  expect(connections).not.toHaveBeenCalled();
});

it("uses USD directly for the store's USD wallet", async () => {
  const findById = jest.fn(async ({ id }) => ({
    id,
    slug: id === "local-wallet" ? "usd" : "token",
  }));
  const service = new ProviderConnections({
    findById: jest.fn().mockResolvedValue({ variant: "agent" }),
    module: {
      identity: { outboundProvider: async () => ({ provider: "openai" }) },
      subjectsToIdentities: provisioned(),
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
    const providerConnection = jest.fn().mockResolvedValue({
      ...managedIdentity,
      subjectId: "agent",
      models: [{ capability: "text", model: "selected", terms }],
    });
    const credentialForDispatch = jest
      .fn()
      .mockResolvedValue("assigned-credential");
    const service = new ProviderConnections({
      findById: jest.fn().mockResolvedValue({ variant: "agent" }),
      module: {
        subjectsToEcommerceModuleStores: {
          find: jest.fn().mockResolvedValue([{ subjectId: "owner" }]),
        },
        subjectsToIdentities: {
          ...provisioned(),
          providerConnection,
        },
        identity: {
          credentialForDispatch,
          outboundProvider: async () => ({ provider, usage: "outbound_api" }),
        },
      },
      modules: {
        billing: { currency: { findById: async () => ({ slug: "usd" }) } },
      },
    } as never);
    const task = { customerId: "buyer", offerId: "offer" };
    const stage = { output: "chat" as const };
    const funding = { payer: "store-owner" as const, currencyId: "wallet-usd" };
    const scope = service.workScope(task, stage, funding);
    const binding = await service.resolveWork("store", "agent", "text", scope);
    expect(binding).toMatchObject({
      mode: "identity",
      provider,
      model: "selected",
      terms: { settlementPolicy: "actual-usd", version: terms.version },
    });
    await expect(service.credential("store", "agent", binding)).resolves.toBe(
      "assigned-credential",
    );
    const orderScope = service.workScope(
      { ...task, orderId: "order" },
      stage,
      funding,
    );
    await expect(
      service.resolveWork("store", "agent", "text", orderScope),
    ).resolves.toMatchObject({
      mode: "identity",
      identityId: binding.identityId,
      model: binding.model,
    });
    providerConnection.mockResolvedValue(undefined);
    await expect(
      service.resolveWork("store", "agent", "text", scope),
    ).rejects.toThrow("this agent");
  },
);

it("rejects a foreign agent connection and a stale pinned version before reading any key", async () => {
  const links = provisioned();
  const credentialForDispatch = jest.fn();
  const service = new ProviderConnections({
    module: {
      subjectsToIdentities: links,
      identity: {
        credentialForDispatch,
        outboundProvider: async () => ({ provider: "openai" }),
      },
      subjectsToEcommerceModuleStores: {
        find: async () => [{ subjectId: "owner" }],
      },
    },
    findById: async () => ({ variant: "agent" }),
  } as never);
  const scope = { payer: "store-owner" as const };
  const binding = await service.resolveWork("store", "worker", "text", scope);
  await expect(
    service.resolveWork("store", "other", "text", scope),
  ).rejects.toThrow("this agent");
  await expect(service.credential("store", "other", binding)).rejects.toThrow(
    "credential changed",
  );
  links.providerConnection.mockResolvedValue({
    ...managedIdentity,
    version: "next",
  });
  await expect(service.credential("store", "worker", binding)).rejects.toThrow(
    "credential changed",
  );
  expect(credentialForDispatch).not.toHaveBeenCalled();
});

it("releases the subject lock after handing the credential to fetch while its response is pending", async () => {
  let locked = false;
  let unlock!: () => void;
  let complete!: (response: Response) => void;
  const released = new Promise<void>((resolve) => {
    unlock = resolve;
  });
  const reply = new Promise<Response>((resolve) => {
    complete = resolve;
  });
  const providers = new ProviderConnections({
    findById: async () => ({ variant: "agent" }),
    module: {
      subjectsToEcommerceModuleStores: { find: async () => [{}] },
      identity: {
        outboundProvider: async () => ({ provider: "openai" }),
        credentialForDispatch: async () => "synthetic-transport-key",
      },
      subjectsToIdentities: {
        providerConnection: async () => managedIdentity,
        withProviderSubjectLock: async (
          _id: string,
          operation: () => Promise<unknown>,
        ) => {
          locked = true;
          try {
            return await operation();
          } finally {
            locked = false;
            unlock();
          }
        },
      },
    },
  } as never);
  const start = jest.fn((key: string) => {
    expect(locked).toBe(true);
    expect(key).toBe("synthetic-transport-key");
    return reply;
  });
  const sent = providers.sendRequest(
    "store",
    managedIdentity.subjectId,
    {
      connectionId: managedIdentity.id,
      identityId: managedIdentity.identityId,
      version: managedIdentity.version,
      provider: "openai",
    },
    start,
  );
  await released;
  expect(start).toHaveBeenCalledTimes(1);
  expect(locked).toBe(false);
  const response = Response.json({ id: "original-request" });
  complete(response);
  await expect(sent).resolves.toBe(response);
});
