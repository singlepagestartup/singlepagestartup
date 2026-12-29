import {
  funnelDefinitionSchema,
  linearFunnelDefinition,
  stageSchema,
  stageCompletionCondition,
  stageWorkCapabilities,
  stageWorkModelSelection,
} from "@sps/crm/models/funnel/sdk/model";
import { OPEN_AI_STAGE_TEXT_DEFAULT } from "@sps/shared-utils";
import { validateFunnelDefinition } from "./utils";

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

it("uses the stage order and instructions for services without generating actions", () => {
  const definition = linearFunnelDefinition(
    funnelDefinitionSchema.parse({
      initialStageId: "review",
      stages: [
        {
          id: "draft",
          name: "Draft",
          output: "image",
          invoiceAfterResult: true,
        },
        {
          id: "review",
          name: "Review",
          evidenceInstruction: "Customer confirms the result.",
        },
      ],
    }),
  );
  expect(definition.initialStageId).toBe("draft");
  expect(definition.stages.every(({ actions }) => actions.length === 0)).toBe(
    true,
  );
  expect(stageCompletionCondition(definition.stages[0])).toContain("invoice");
  expect(definition.stages[1].waiting?.reminderSeconds).toHaveLength(2);
  expect(linearFunnelDefinition(definition)).toEqual(definition);
});

it("can invoice in chat only after an active file stage without its own invoice", () => {
  const employee = "5bd2af60-e3f0-4494-a8b1-c645c2369130";
  const definition = funnelDefinitionSchema.parse({
    initialStageId: "draft",
    stages: [
      {
        id: "draft",
        name: "Draft",
        output: "image",
        defaultAssigneeSubjectId: employee,
      },
      { id: "old", name: "Archived", archived: true },
      {
        id: "pay",
        name: "Approval",
        output: "chat",
        invoiceAfterResult: true,
        defaultAssigneeSubjectId: employee,
      },
    ],
  });
  const validate = () =>
    validateFunnelDefinition(definition, "individual-service");
  expect(validate).not.toThrow();
  definition.stages[0].invoiceAfterResult = true;
  expect(validate).toThrow("Invoice an approved file");
  definition.stages[0].invoiceAfterResult = false;
  definition.stages[0].output = "chat";
  expect(validate).toThrow("Invoice an approved file");
  definition.stages[0].output = "pdf";
  expect(validate).not.toThrow();
  definition.stages[0].archived = true;
  definition.initialStageId = "pay";
  expect(validate).toThrow("Invoice an approved file");
});

it("keeps an ongoing paid conversation on one chat stage without a delivery or invoice", () => {
  const stage = {
    id: "dialogue",
    name: "Dialogue",
    defaultAssigneeSubjectId: "5bd2af60-e3f0-4494-a8b1-c645c2369130",
    output: "chat",
    ongoingChat: true,
  };
  const dialogue = (overrides = {}, includeNext = false) =>
    funnelDefinitionSchema.parse({
      initialStageId: stage.id,
      stages: [
        { ...stage, ...overrides },
        { ...stage, id: "finish", ongoingChat: false, archived: !includeNext },
      ],
    });
  expect(() =>
    validateFunnelDefinition(dialogue(), "individual-service"),
  ).not.toThrow();
  for (const invalid of [
    dialogue({ output: "pdf" }),
    dialogue({ invoiceAfterResult: true }),
    dialogue({ evidenceInstruction: "Approve" }),
    dialogue({}, true),
  ]) {
    expect(() =>
      validateFunnelDefinition(invalid, "individual-service"),
    ).toThrow("Ongoing chat");
  }
  expect(() => validateFunnelDefinition(dialogue(), "consultation")).toThrow(
    "Ongoing chat",
  );
});

it("requires a configured employee for each active service stage", () => {
  const definition = funnelDefinitionSchema.parse({
    initialStageId: "work",
    stages: [{ id: "work", name: "Work", output: "image" }],
  });
  expect(() =>
    validateFunnelDefinition(definition, "individual-service"),
  ).toThrow("Select one store AI employee");
  definition.stages[0].defaultAssigneeSubjectId =
    "5bd2af60-e3f0-4494-a8b1-c645c2369130";
  expect(() =>
    validateFunnelDefinition(definition, "individual-service"),
  ).not.toThrow();
  const second = { ...definition.stages[0], id: "approve" };
  definition.stages.push(second);
  expect(() =>
    validateFunnelDefinition(definition, "individual-service"),
  ).not.toThrow();
  second.defaultAssigneeSubjectId = "916c0e42-a676-49c4-aa6b-431541abe96f";
  expect(() =>
    validateFunnelDefinition(definition, "individual-service"),
  ).toThrow("Select one store AI employee");
  expect(() => validateFunnelDefinition(definition, "physical-order")).toThrow(
    "File output requires",
  );
});

it("uses the stage output and selected operations to resolve image capabilities", () => {
  expect(stageWorkCapabilities({ output: "image", operations: [] })).toEqual([
    "image",
  ]);
  expect(
    stageWorkCapabilities({ output: "image", operations: ["request-routing"] }),
  ).toEqual(["image", "decision"]);
});

it("reads legacy stage skills without requiring an active assignee or selection limit", () => {
  const skillId = "5bd2af60-e3f0-4494-a8b1-c645c2369129";
  const skillIds = Array.from({ length: 7 }, () => skillId);
  const stage = {
    id: "cover",
    name: "Cover",
    actions: [],
    skillIds,
  };
  expect(
    funnelDefinitionSchema.parse({
      initialStageId: stage.id,
      stages: [stage],
    }).stages[0].skillIds,
  ).toEqual(skillIds);
});
