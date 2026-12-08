import {
  funnelDefinitionSchema,
  linearFunnelDefinition,
  stageSchema,
  stageCompletionCondition,
  stageWorkCapabilities,
  stageWorkModelSelection,
} from "@sps/crm/models/funnel/sdk/model";
import { randomUUID } from "node:crypto";
import { OPEN_AI_STAGE_TEXT_DEFAULT } from "@sps/shared-utils";
import { Service } from ".";
import { validateFunnelDefinition } from "./utils";

it("returns ordered stage and offer projections from the scoped funnel", async () => {
  const row = {
    id: randomUUID(),
    storeId: randomUUID(),
    slug: "cover-design",
    bindings: { offerIds: [randomUUID()], formIds: [], productIds: [] },
    definition: {
      initialStageId: "intake",
      stages: [{ id: "intake", name: "Intake", actions: [] }],
    },
  };
  const scopedBySlug = jest.fn().mockResolvedValue(row);
  const service: Service = Object.assign(Object.create(Service.prototype), {
    repository: { scopedBySlug },
  });
  const result = await service.getBySlug({
    storeId: row.storeId,
    funnelSlug: row.slug,
  });
  expect(result.bindings).toEqual(row.bindings);
  expect(result.definition).toEqual(row.definition);
  expect(result).not.toHaveProperty("publishedVersion");
});

it("rejects old payment behavior and strips retired authoring fields", () => {
  const historical = {
    id: "confirmation",
    name: "Confirmation",
    instruction: "",
    behavior: "order-payment",
    workFunding: { payer: "customer" },
    actions: [],
  };
  expect(stageSchema.safeParse(historical).success).toBe(false);
  const writable = funnelDefinitionSchema.parse({
    initialStageId: historical.id,
    workFunding: { payer: "customer" },
    stages: [
      {
        ...historical,
        behavior: undefined,
        resultPricing: { kind: "offer" },
      },
    ],
  });
  expect(writable).not.toHaveProperty("workFunding");
  expect(writable.stages[0]).not.toHaveProperty("workFunding");
  expect(writable.stages[0]).not.toHaveProperty("resultPricing");
});

it("defaults explicit Astra to High while preserving legacy stages and model boundaries", () => {
  const read = (options: object) =>
    funnelDefinitionSchema.parse({
      initialStageId: "draft",
      stages: [{ id: "draft", name: "Draft", actions: [], ...options }],
    }).stages[0];
  const legacyModel = {
    modelId: "gpt-5.4-mini-2026-03-17",
    reasoning: "low",
  } as const;
  const image = { modelId: "gpt-image-2.5-flare-2026-09-08" };
  const buyerModel = {
    modelId: OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
    reasoning: "medium",
  } as const;

  expect(stageWorkModelSelection(read({}), "text")).toBeUndefined();
  expect(stageWorkModelSelection(read({}), "text", buyerModel)).toEqual(
    buyerModel,
  );
  const astra = read({
    provider: { modelId: OPEN_AI_STAGE_TEXT_DEFAULT.modelId },
  });
  expect(stageWorkModelSelection(astra, "text", buyerModel)).toEqual({
    ...OPEN_AI_STAGE_TEXT_DEFAULT,
    provider: "openai",
  });
  const pdf = read({ output: "pdf", provider: buyerModel });
  expect(stageWorkModelSelection(pdf, "text")).toEqual({
    ...buyerModel,
    provider: "openai",
  });
  expect(stageWorkModelSelection(pdf, "decision", buyerModel)).toBeUndefined();

  const legacy = read({ provider: legacyModel });
  expect(stageWorkModelSelection(legacy, "text", buyerModel)).toEqual({
    ...legacyModel,
    provider: "openai",
  });
  const oldWithoutEffort = read({ provider: { modelId: "gpt-4.1-mini" } });
  expect(stageWorkModelSelection(oldWithoutEffort, "text")).toEqual({
    modelId: "gpt-4.1-mini",
    provider: "openai",
  });

  const cover = read({ output: "image", provider: image });
  expect(stageWorkModelSelection(cover, "image", buyerModel)).toEqual({
    ...image,
    provider: "openai",
  });
  expect(
    stageWorkModelSelection(cover, "decision", buyerModel),
  ).toBeUndefined();
  for (const options of [
    { output: "image", provider: legacyModel },
    { output: "image", provider: OPEN_AI_STAGE_TEXT_DEFAULT },
    { output: "chat", provider: image },
    { output: "image", provider: { ...image, reasoning: "high" } },
    {
      output: "chat",
      provider: { modelId: "gpt-4.1-mini", reasoning: "high" },
    },
    { output: "chat", provider: { ...buyerModel, reasoning: "low" } },
    { output: "chat", provider: { ...buyerModel, reasoning: "xhigh" } },
    { output: "chat", provider: { modelId: "gpt-unknown" } },
  ]) {
    expect(() => read(options)).toThrow();
  }
});

it("rejects unknown targets and stage IDs that cannot identify a single stage", () => {
  const action = {
    id: "reply",
    name: "Reply",
    actors: ["manager"],
    evidence: ["manual"],
    nextStageId: "missing",
  };
  const stage = { id: "intake", name: "Intake", actions: [action] };
  const definition = funnelDefinitionSchema.parse({
    initialStageId: stage.id,
    stages: [stage],
  });
  expect(() => validateFunnelDefinition(definition, "consultation")).toThrow(
    "unknown stage",
  );
  const duplicate = {
    ...definition,
    stages: [...definition.stages, ...definition.stages],
  };
  expect(() => validateFunnelDefinition(duplicate, "consultation")).toThrow(
    "must be unique",
  );
});

it("rejects a manager action for evidence from another module", () => {
  const definition = funnelDefinitionSchema.parse({
    initialStageId: "confirmation",
    stages: [
      {
        id: "confirmation",
        name: "Confirmation",
        actions: [
          {
            id: "confirm",
            name: "Confirm",
            actors: ["manager"],
            evidence: ["external-event"],
            outcome: "completed",
          },
        ],
      },
    ],
  });
  expect(() => validateFunnelDefinition(definition, "consultation")).toThrow(
    "System evidence requires a system action",
  );
});

it("retains result acceptance and delivery milestones and gives the last active stage a terminal action", () => {
  const definition = linearFunnelDefinition(
    funnelDefinitionSchema.parse({
      initialStageId: "review",
      stages: [
        {
          id: "review",
          name: "Review",
          actions: [
            {
              id: "accept",
              name: "Accept",
              actors: ["system"],
              evidence: ["result-accepted"],
            },
          ],
        },
        {
          id: "confirm",
          name: "Confirmation",
          behavior: "external-event",
        },
        {
          id: "deliver",
          name: "Deliver",
          actions: [
            {
              id: "delivered",
              name: "Delivered",
              actors: ["system"],
              evidence: ["delivery"],
              deliveryStage: "delivered",
            },
          ],
        },
        { id: "archive", name: "Archive", archived: true },
      ],
    }),
  );
  expect(definition.stages[0].actions).toMatchObject([
    {
      actors: ["system"],
      evidence: ["result-accepted"],
      nextStageId: "confirm",
    },
  ]);
  expect(stageCompletionCondition(definition.stages[1])).toBeUndefined();
  expect(definition.stages[1].actions).toMatchObject([
    {
      actors: ["system"],
      evidence: ["external-event"],
      nextStageId: "deliver",
    },
  ]);
  expect(definition.stages[2].actions).toMatchObject([
    {
      actors: ["system"],
      evidence: ["delivery"],
      deliveryStage: "delivered",
      outcome: "completed",
    },
  ]);
  expect(() =>
    validateFunnelDefinition(definition, "physical-order"),
  ).not.toThrow();
  expect(linearFunnelDefinition(definition)).toEqual(definition);
});

it("allows file output for individual services with CRM stage settings alone", () => {
  const definition = funnelDefinitionSchema.parse({
    initialStageId: "work",
    stages: [{ id: "work", name: "Work", output: "image" }],
  });
  expect(() =>
    validateFunnelDefinition(definition, "individual-service"),
  ).not.toThrow();
  expect(() => validateFunnelDefinition(definition, "physical-order")).toThrow(
    "File output requires an individual-service funnel",
  );
});

it("keeps the marketplace cover brief on image stages only", () => {
  const stage = {
    id: "cover",
    name: "Marketplace cover",
    actions: [],
    operations: ["vision"],
    imageBrief: "marketplace-cover",
  };
  const parse = (output?: string) =>
    funnelDefinitionSchema.parse({
      initialStageId: stage.id,
      stages: [{ ...stage, output }],
    });

  const [image] = parse("image").stages;
  expect(image.imageBrief).toBe("marketplace-cover");
  expect(stageWorkCapabilities(image)).toEqual(["image"]);
  const automatic = funnelDefinitionSchema.parse({
    initialStageId: image.id,
    stages: [{ ...image, imageBriefAutoGenerate: true }],
  }).stages[0];
  expect(stageWorkCapabilities(automatic)).toEqual(["image", "decision"]);
  expect(() =>
    funnelDefinitionSchema.parse({
      initialStageId: image.id,
      stages: [{ ...automatic, imageBrief: undefined }],
    }),
  ).toThrow("Automatic cover generation requires a marketplace cover brief");
  expect(stageWorkCapabilities({ ...image, imageBrief: undefined })).toEqual([
    "image",
  ]);
  expect(() => parse()).toThrow(
    "Marketplace cover brief requires image output",
  );
  expect(() => parse("pdf")).toThrow(
    "Marketplace cover brief requires image output",
  );
});

it("preserves explicit skill selections on the assigned stage", () => {
  const skillId = "5bd2af60-e3f0-4494-a8b1-c645c2369129";
  const assigneeId = "5bd2af60-e3f0-4494-a8b1-c645c2369130";
  const stage = {
    id: "cover",
    name: "Cover",
    actions: [],
    skillIds: [skillId],
  };
  expect(() =>
    funnelDefinitionSchema.parse({ initialStageId: stage.id, stages: [stage] }),
  ).toThrow("Stage skills require an assigned agent");
  const assigned = { ...stage, defaultAssigneeSubjectId: assigneeId };
  expect(
    funnelDefinitionSchema.parse({
      initialStageId: stage.id,
      stages: [assigned],
    }).stages[0].skillIds,
  ).toEqual([skillId]);
  expect(() =>
    funnelDefinitionSchema.parse({
      initialStageId: stage.id,
      stages: [{ ...assigned, skillIds: [skillId, skillId] }],
    }),
  ).toThrow();
});
