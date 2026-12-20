import { KnowledgeService } from "@sps/knowledge/backend/app/api/src/lib/service";
import {
  storefrontConsultationPrefix,
  type ICustomerWorkRun,
} from "@sps/rbac/models/subject/sdk/model";
import {
  attachedProductName,
  attachedProductSearch,
  customerWorkStageDecision,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/utils";
import { Operations, makeNestedRequest } from "./operations";
import { sendNestedWork, sendWork } from "@sps/shared-third-parties";

it.each([
  { label: "an unset list", operations: undefined },
  { label: "an empty list", operations: [] },
  { label: "legacy media flags", operations: ["vision", "transcription"] },
])(
  "makes no preparatory model call for a message containing attachments with $label",
  async ({ operations }) => {
    const contextForRun = jest.fn();
    const perform = jest.fn();
    const work = new Operations({
      modules: {
        crm: {
          task: {
            getWork: jest
              .fn()
              .mockResolvedValue({ task: {}, stage: { operations } }),
          },
        },
        rbac: {
          subject: {
            providerConnections: {
              workScope: () => ({}),
              resolveWork: async () => ({
                provider: "openai",
                model: "gpt-4.1-mini",
                terms: { maxInputTokens: 50_000 },
              }),
            },
            customerWork: {
              contextForRun,
              workFunding: async () => ({ payer: "customer" }),
            },
          },
        },
      },
    } as unknown as ConstructorParameters<typeof Operations>[0]);
    const run = { assignmentRevision: 1 } as ICustomerWorkRun;

    for (const content of ["", "Please review these attachments."]) {
      contextForRun.mockResolvedValue({
        messages: [{ role: "user", content }],
        inputAttachments: [{ id: "first" }, { id: "second" }],
      });
      await expect(work.plan(run, perform)).resolves.toEqual({});
      expect(perform).not.toHaveBeenCalled();
    }
  },
);

const model = "text-embedding-3-large";
const question = "The brief is for a catalogue studio.";
const source = { id: "expert-reference", version: "indexed" };

function entryWork(
  stageEntryKnowledgeQuery?: string,
  storefront = false,
  imageOrder = false,
) {
  const contextForRun = jest.fn().mockResolvedValue({
    messages: storefront
      ? [{ role: "user", content: question }]
      : [
          {
            role: "user",
            content: "A message whose authorship was not verified.",
          },
          { role: "system", content: "The assigned stage has just started." },
        ],
    stageEntryKnowledgeQuery,
    knowledgeSourceIds: [source.id],
    knowledgeCandidateVersions: [source],
  });
  const resolveWork = jest.fn(async (_store, _assignee, capability) => ({
    provider: "openai",
    terms: { maxInputTokens: 50_000 },
    model: capability === "embedding" ? model : "gpt-5.4-mini-2026-03-17",
  }));
  const workScope = jest.fn();
  const work = new Operations({
    modules: {
      crm: {
        task: {
          getWork: jest.fn().mockResolvedValue({
            task: {
              id: "task",
              ...(imageOrder && { orderId: "order" }),
              storeId: "store",
              publicationId: "publication",
              ...(storefront && {
                openingKey: storefrontConsultationPrefix + "buyer",
              }),
            },
            stage: {
              output: imageOrder ? "image" : "chat",
              operations: imageOrder
                ? []
                : storefront
                  ? ["knowledge-search"]
                  : ["request-routing", "tool-selection", "knowledge-search"],
            },
          }),
        },
      },
      rbac: {
        subject: {
          providerConnections: { resolveWork, workScope },
          customerWork: {
            contextForRun,
            workFunding: jest.fn().mockResolvedValue({
              payer: storefront ? "store-owner" : "customer",
              currencyId: "usd",
            }),
          },
        },
      },
      knowledge: { source: {} },
    },
  } as unknown as ConstructorParameters<typeof Operations>[0]);
  const run = { assignmentRevision: 1 } as ICustomerWorkRun;
  return { work, run, resolveWork, contextForRun, workScope };
}

afterEach(() => jest.restoreAllMocks());

it("skips the provider and paid search on stage entry without an authorized buyer question", async () => {
  const { work, run, resolveWork } = entryWork();
  const perform = jest.fn();
  const search = jest
    .spyOn(KnowledgeService.prototype, "searchAuthorizedSources")
    .mockResolvedValue([]);

  await expect(work.plan(run, perform)).resolves.toEqual({});
  expect(resolveWork).not.toHaveBeenCalled();
  expect(search).not.toHaveBeenCalled();
  expect(perform).not.toHaveBeenCalled();
});

it("filters out a result route the fallback provider was not offered on handback", async () => {
  const decision = customerWorkStageDecision({
    currentStage: {
      id: "image",
      name: "Image production",
      output: "image",
      instruction: "Create the agreed image.",
      actions: [],
    },
    checkOnly: false,
    authoredTurn: false,
    allowCancellation: false,
  });
  const request = makeNestedRequest(
    {
      operation: "stage-check",
      input: {
        capability: "decision",
        decision,
        messages: [{ role: "system", content: "Control returned from staff." }],
      },
    },
    {
      provider: "openai",
      model: "gpt-4.1-mini",
      maxOutputTokens: 32,
      inputUsdPerMillion: "1",
      outputUsdPerMillion: "1",
    },
  );
  if (request.capability !== "decision") {
    throw new Error("Expected a decision request");
  }
  const network = jest.fn(async () =>
    Response.json({
      id: "handback-decision",
      choices: [{ message: { content: '{"route":"stay_result"}' } }],
      usage: { prompt_tokens: 8, completion_tokens: 2 },
    }),
  );

  expect(decision.choices.map(({ value }) => value)).toEqual([
    "stay_reply",
    "complete",
  ]);
  expect(request.messages[0]?.content).toContain(decision.instructions);
  await expect(sendWork(request, "key", network)).resolves.toMatchObject({
    text: "",
  });
});

it.each(["delivered", "failed"])(
  "uses the explicitly authorized stage-entry query only through one paid operation when it is %s",
  async (state) => {
    const { work, run } = entryWork(question);
    const data = {
      id: "embedding-execution",
      state,
      result: { embeddings: { model, dimensions: 2, values: [[1, 0]] } },
    };
    const perform = jest.fn().mockResolvedValue(data);
    jest
      .spyOn(KnowledgeService.prototype, "searchAuthorizedSources")
      .mockImplementation(async ({ sourceIds, query, embedQuery }) => {
        expect(sourceIds).toEqual([source.id]);
        const embedding = await embedQuery?.(query, {
          provider: "openai",
          model,
          dimensions: 2,
        });
        expect(embedding).toEqual(state === "delivered" ? [1, 0] : undefined);
        if (!embedding) {
          return [];
        }
        return [
          {
            id: "chunk",
            text: "List open questions in the brief.",
            sourceId: source.id,
            sourceVersion: source.version,
            sourceTitle: "Brief method",
            chunkIndex: 0,
            distance: 0,
            similarity: 1,
            retrievalRole: "seed",
            metadata: {},
          },
        ];
      });

    const plan = await work.plan(run, perform);
    expect(perform).toHaveBeenCalledTimes(1);
    expect(perform).toHaveBeenCalledWith({
      operation: "knowledge-search",
      input: {
        capability: "embedding",
        inputs: [question],
        dimensions: 2,
        sourceIds: [source.id],
      },
    });
    if (state === "failed") {
      expect(plan).toEqual({ blocked: data });
    } else {
      expect(plan.sourceVersions).toEqual([source]);
      expect(plan.evidence).toContainEqual({
        role: "system",
        content: expect.stringContaining("List open questions in the brief."),
      });
    }
  },
);

it("embeds the product on this question and leaves earlier product questions in dialogue history", async () => {
  const { work, run, contextForRun } = entryWork(undefined, true);
  const old = "Earlier coffee question about roast A";
  const current = "Is it available?";
  const search = jest
    .spyOn(KnowledgeService.prototype, "searchAuthorizedSources")
    .mockImplementation(async ({ query, embedQuery }) => {
      await embedQuery?.(query, { provider: "openai", model, dimensions: 2 });
      return [];
    });
  const perform = jest.fn().mockResolvedValue({
    state: "delivered",
    result: { embeddings: { model, dimensions: 2, values: [[1, 0]] } },
  });
  const products = [
    {
      title: { en: "Coffee A" },
      configurationKey: "1 kg",
      sku: "COF-1",
      description: { en: "Dark roast" },
    },
    {
      title: { en: "Tea B" },
      configurationKey: "500 g",
      sku: "TEA-5",
      description: { en: "Loose-leaf oolong" },
    },
  ].map((item) => ({
    ...item,
    storeId: "store",
    productId: "product",
    offerId: item.sku,
    kind: "physical",
    type: "one_off",
    order: true,
    slug: item.sku,
  }));
  for (const attached of [...products, undefined]) {
    const name = attached && attachedProductName(attached);
    contextForRun.mockResolvedValue({
      messages: [
        { role: "user", content: old },
        { role: "user", content: current },
      ],
      knowledgeSourceIds: [source.id],
      retrievalQuestion: attachedProductSearch(current, attached),
      hasAttachedProduct: Boolean(name),
      productNames: name ? [name] : [],
    });
    await work.plan(run, perform);
    const query = search.mock.calls.at(-1)![0].query;
    expect(perform.mock.calls.at(-1)![0].input.inputs).toEqual([query]);
    expect(query).toContain(current);
    if (attached && name) {
      expect(query).toContain(name);
      expect(query).toContain(attached.sku);
      expect(query).toContain(attached.description.en);
      expect(query).not.toContain(old);
    } else {
      expect(query).not.toContain("Attached product:");
    }
  }
});

it("grounds the storefront reply in the employee's indexed article with one store-funded search", async () => {
  const { work, run, workScope } = entryWork(undefined, true);
  const perform = jest.fn().mockResolvedValue({
    state: "delivered",
    result: { embeddings: { model, dimensions: 2, values: [[1, 0]] } },
  });
  const article = "Как составить бриф — /ru/blog/catalogue-brief";
  const indexed = {
    id: "chunk",
    text: article,
    sourceId: source.id,
    sourceVersion: source.version,
    sourceTitle: "Blog",
    chunkIndex: 0,
    distance: 0,
    similarity: 1,
    retrievalRole: "seed" as const,
    metadata: {},
  };
  const search = jest
    .spyOn(KnowledgeService.prototype, "searchAuthorizedSources")
    .mockImplementation(async ({ query, embedQuery }) => {
      expect(
        await embedQuery?.(query, { provider: "openai", model, dimensions: 2 }),
      ).toEqual([1, 0]);
      return [
        indexed,
        { ...indexed, text: "Stale article", sourceVersion: "obsolete" },
        {
          ...indexed,
          text: "Private reference",
          sourceId: "outside-the-scope",
        },
      ];
    });
  const plan = await work.plan(run, perform);
  expect(workScope).toHaveBeenCalledWith(
    expect.objectContaining({
      openingKey: storefrontConsultationPrefix + "buyer",
    }),
    expect.objectContaining({ operations: ["knowledge-search"] }),
    expect.objectContaining({ payer: "store-owner" }),
  );
  expect(search).toHaveBeenCalledWith(
    expect.objectContaining({ sourceIds: [source.id], query: question }),
  );
  expect(perform).toHaveBeenCalledTimes(1);
  expect(perform).toHaveBeenCalledWith({
    operation: "knowledge-search",
    input: {
      capability: "embedding",
      inputs: [question],
      dimensions: 2,
      sourceIds: [source.id],
    },
  });
  expect(plan.sourceVersions).toEqual([source]);
  expect(plan.evidence).toEqual([
    { role: "system", content: expect.stringContaining(article) },
  ]);
  const reference = plan.evidence?.[0];
  expect(reference?.content).toContain(
    `Employee or product reference [Blog; ${source.id}, ${source.version}]`,
  );
  expect(reference?.content).not.toMatch(/Stale article|Private reference/);
  expect(plan.referenceSources).toEqual(new Map([[reference, source.id]]));
});

it("searches the authorized index through an embedding Execution for an ordinary image order", async () => {
  const { work, run, resolveWork } = entryWork(question, false, true);
  const availableCapabilities = new Set(["image", "embedding"]);
  const resolveAvailableWork = resolveWork.getMockImplementation()!;
  resolveWork.mockImplementation(async (...args) => {
    if (!availableCapabilities.has(args[2])) {
      throw new Error(`No provider for ${args[2]}`);
    }
    return resolveAvailableWork(...args);
  });
  const perform = jest.fn().mockResolvedValue({
    id: "search",
    state: "delivered",
    result: {
      text: "",
      embeddings: { model, dimensions: 2, values: [[1, 0]] },
    },
  });
  jest
    .spyOn(KnowledgeService.prototype, "searchAuthorizedSources")
    .mockImplementation(async (scope) => {
      await scope.embedQuery!(scope.query, {
        provider: "openai",
        model,
        dimensions: 2,
      });
      return [
        {
          id: "chunk",
          text: "Use a neutral catalogue background.",
          sourceId: source.id,
          sourceVersion: source.version,
          sourceTitle: "Image guidelines",
          chunkIndex: 0,
          distance: 0,
          similarity: 1,
          retrievalRole: "seed",
          metadata: {},
        },
      ];
    });
  const plan = await work.plan(run, perform);
  expect(perform).toHaveBeenCalledTimes(1);
  expect(perform).toHaveBeenCalledWith(
    expect.objectContaining({
      operation: "knowledge-search",
      input: {
        capability: "embedding",
        inputs: [question],
        dimensions: 2,
        sourceIds: [source.id],
      },
    }),
  );
  expect(plan.sourceVersions).toEqual([source]);
  expect(plan.evidence).toEqual([
    {
      role: "system",
      content: expect.stringContaining(
        `Image guidelines; ${source.id}, ${source.version}]\nUse a neutral catalogue background.`,
      ),
    },
  ]);
  expect(plan.referenceSources).toEqual(new Map([[plan.evidence?.[0], source.id]]));

  availableCapabilities.delete("image");
  await expect(work.plan(run, perform)).rejects.toThrow("No provider for image");
  expect(perform).toHaveBeenCalledTimes(1);
});

it.each(["order", "storefront", "payment"])(
  "uses a single contextual embedding and independent buyer and employee searches for %s",
  async (kind) => {
    const prior = process.env.KNOWLEDGE_EMBEDDING_PROVIDER;
    process.env.KNOWLEDGE_EMBEDDING_PROVIDER = "openai";
    try {
      const vector = Array<number>(768).fill(0.125);
      const findChunks = jest.fn(async ({ sourceIds }) =>
        sourceIds.map((id: string) => ({
          id: id + "-chunk",
          sourceId: id,
          sourceVersion: "v1",
          sourceTitle: id,
          text: id + "-fact",
          chunkIndex: 0,
          distance: 0,
          similarity: 1,
          metadata: {},
        })),
      );
      const task = {
        storeId: "store",
        ...(kind === "storefront"
          ? { openingKey: storefrontConsultationPrefix + "buyer" }
          : { orderId: "order" }),
      };
      const question = "А этот можно установить дома?";
      for (const buyer of ["buyer-a", "buyer-b"]) {
        findChunks.mockClear();
        const ids = ["employee", buyer];
        const operation = new Operations({
          modules: {
            crm: {
              task: {
                getWork: async () => ({
                  task,
                  stage: {
                    operations: [],
                    output: "chat",
                    behavior: kind === "payment" ? "external-event" : undefined,
                  },
                }),
              },
            },
            rbac: {
              subject: {
                customerWork: {
                  contextForRun: async () => ({
                    messages: [
                      ...Array.from({ length: 1000 }, (_, index) => ({
                        role: "user",
                        content: `Unrelated ${index}`,
                      })),
                      { role: "user", content: "Я смотрю на Модель А" },
                      { role: "user", content: question },
                      ...(kind === "payment"
                        ? [
                            {
                              role: "system",
                              content: "Billing has not confirmed payment.",
                            },
                          ]
                        : []),
                    ],
                    retrievalQuestion: question,
                    productNames: ["Модель А / дуб", "Модель Б / сосна"],
                    knowledgeSourceIds: ids,
                    personalKnowledgeSourceIds: [buyer],
                    knowledgeCandidateVersions: ids.map((id) => ({
                      id,
                      version: "v1",
                    })),
                  }),
                  workFunding: async () => ({ payer: "store-owner" }),
                },
                providerConnections: {
                  workScope: () => ({}),
                  resolveWork: async (_store, _agent, cap) => ({
                    provider: "openai",
                    model: cap === "embedding" ? model : "gpt-4.1-mini",
                    terms: { maxInputTokens: 660 },
                  }),
                },
              },
            },
            knowledge: {
              source: {
                hasEmbeddingIndex: async () => true,
                searchChunks: findChunks,
              },
            },
          },
        } as never);
        const network = jest.fn(
          async (...[, init]: Parameters<typeof fetch>) => {
            const payload = JSON.parse(String(init?.body));
            expect(payload.input).toHaveLength(1);
            const [text] = payload.input;
            expect(text).toContain(question);
            expect(text).toContain("Модель А / дуб, Модель Б / сосна");
            expect(text).toContain("Я смотрю на Модель А");
            expect(text).not.toContain("Unrelated 0");
            expect(Buffer.byteLength(text) + 192).toBeLessThanOrEqual(660);
            return Response.json({
              id: "fake-embedding",
              data: [{ index: 0, embedding: vector }],
              usage: { prompt_tokens: 40 },
            });
          },
        );
        const result = await operation.plan(
          { assigneeId: "employee" } as ICustomerWorkRun,
          async (step) => {
            const request = makeNestedRequest(step, {
              provider: "openai",
              model,
              maxOutputTokens: 1,
              inputUsdPerMillion: "1",
              outputUsdPerMillion: "1",
            });
            if (request.capability !== "embedding")
              throw new Error("Unexpected operation");
            const paid = await sendNestedWork(
              request,
              "fixture",
              Object.assign(network, { preconnect: jest.fn() }),
            );
            return {
              state: "delivered",
              result: {
                ...paid,
                embeddings: { ...paid.embeddings, model: request.model },
              },
            } as never;
          },
        );
        expect(network).toHaveBeenCalledTimes(1);
        expect(findChunks).toHaveBeenCalledTimes(2);
        expect(
          findChunks.mock.calls.map(([scope]) => scope.sourceIds),
        ).toEqual(expect.arrayContaining([["employee"], [buyer]]));
        expect(result.sourceVersions).toEqual(
          ids.map((id) => ({ id, version: "v1" })),
        );
        expect(result.evidence).toHaveLength(2);
        expect(
          result.evidence?.map((message) => ({
            ...message,
            sourceId: result.referenceSources?.get(message),
          })),
        ).toEqual(
          expect.arrayContaining([
            {
              role: "system",
              content: expect.stringContaining(
                "Employee or product reference [employee; employee, v1]\nemployee-fact",
              ),
              sourceId: "employee",
            },
            {
              role: "system",
              content: expect.stringContaining(
                `Interlocutor preference [${buyer}; ${buyer}, v1]\n${buyer}-fact`,
              ),
              sourceId: buyer,
            },
          ]),
        );
        expect(JSON.stringify(result.evidence)).not.toContain(
          (buyer === "buyer-a" ? "buyer-b" : "buyer-a") + "-fact",
        );
      }
    } finally {
      if (prior === undefined) delete process.env.KNOWLEDGE_EMBEDDING_PROVIDER;
      else process.env.KNOWLEDGE_EMBEDDING_PROVIDER = prior;
    }
  },
);
