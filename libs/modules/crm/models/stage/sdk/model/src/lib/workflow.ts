import { z } from "zod";
import {
  openAIStageTextModel,
  OPEN_AI_STAGE_TEXT_REASONING,
  OPEN_AI_WORK_MODELS,
  openAIChatReasoning,
  providerReasoningEffortValues,
  type IOpenAIWorkModelSelection,
} from "@sps/shared-utils";

export const evidenceKindSchema = z.enum([
  "manual",
  "message",
  "model-result",

  "external-event",
  "delivery",
  "file-access",
  "order-created",
]);

export const actorKindSchema = z.enum(["manager", "human", "ai", "system"]);
export const outcomeSchema = z.enum(["completed", "closed-without-result"]);
export const stageIdSchema = z.string().trim().min(1).max(80);

const actionSchema = z.object({
  id: stageIdSchema,
  name: z.string().trim().min(1).max(150),
  instruction: z.string().trim().max(4000).optional(),
  actors: z.array(actorKindSchema).min(1),
  evidence: z.array(evidenceKindSchema).min(1),
  deliveryStage: z.enum(["preparing", "in-transit", "delivered"]).optional(),
  nextStageId: stageIdSchema.optional(),
  outcome: outcomeSchema.optional(),
});

const waitingSchema = z.object({
  expectedEvent: evidenceKindSchema.exclude(["manual", "model-result"]),
  deadlineSeconds: z.number().int().positive().max(31_536_000).optional(),
  reminderSeconds: z.array(z.number().int().positive()).max(20).default([]),
  completionEvidence: z.array(evidenceKindSchema).max(8).default([]),
  silenceOutcome: outcomeSchema
    .transform(() => "closed-without-result" as const)
    .optional(),
});

export const workOperationSchema = z.enum([
  "request-routing",
  "tool-selection",
  "compression",
  "knowledge-search",
  "vision",
  "transcription",
]);

export type TWorkOperation = z.infer<typeof workOperationSchema>;

export const stageSchema = z
  .object({
    id: stageIdSchema,
    name: z.string().trim().min(1).max(150),
    instruction: z.string().trim().max(4000).default(""),
    behavior: z.literal("external-event").optional(),
    output: z.enum(["chat", "pdf", "image"]).optional(),
    provider: z
      .object({
        modelId: z.string().trim().min(1).max(150),
        reasoning: z.enum(providerReasoningEffortValues).optional(),
      })
      .strict()
      .optional(),
    decisionModelId: z.string().trim().min(1).max(150).optional(),
    operations: z
      .array(workOperationSchema)
      .max(6)
      .refine((values) => new Set(values).size === values.length)
      .optional(),
    archived: z.boolean().optional(),
    ongoingChat: z.boolean().optional(),
    invoiceAfterResult: z.boolean().optional(),
    evidenceInstruction: z.string().trim().max(4000).optional(),
    missingDataInstruction: z.string().trim().max(4000).optional(),
    defaultAssigneeSubjectId: z.uuid().optional(),
    // Historical workflow definitions can still contain these IDs.
    skillIds: z.array(z.uuid()).optional(),
    actions: z.array(actionSchema).max(100).default([]),
    waiting: waitingSchema.optional(),
  })
  .superRefine(({ output, provider }, context) => {
    if (!provider) {
      return;
    }
    const kind = output === "image" ? "image" : "text";
    const nativeModelId = provider.modelId.replace(/^openai\//, "");
    if (
      OPEN_AI_WORK_MODELS[kind === "text" ? "image" : "text"].some(
        (id) => id === nativeModelId,
      )
    ) {
      context.addIssue({
        code: "custom",
        path: ["provider", "modelId"],
        message: "Choose a model that supports the stage output",
      });
    }
    if (provider.reasoning) {
      const allowedEfforts = openAIStageTextModel(provider.modelId)
        ? OPEN_AI_STAGE_TEXT_REASONING
        : openAIChatReasoning(provider.modelId)?.supportedEfforts;
      if (
        kind !== "text" ||
        !allowedEfforts?.some((effort) => effort === provider.reasoning)
      ) {
        context.addIssue({
          code: "custom",
          path: ["provider", "reasoning"],
          message: "The selected model does not support this reasoning effort",
        });
      }
    }
  });

export interface IFunnelAction extends z.infer<typeof actionSchema> {}
export interface IFunnelStage extends z.infer<typeof stageSchema> {}

const operationCapabilities = {
  "request-routing": "decision",
  "tool-selection": "decision",
  "knowledge-search": "embedding",
  compression: "compression",
  vision: "vision",
  transcription: "transcription",
} as const satisfies Record<TWorkOperation, string>;

export type TStageWorkCapability =
  "text" | "image" | (typeof operationCapabilities)[TWorkOperation];

export function stageWorkModelSelection(
  stage: Pick<IFunnelStage, "output" | "provider" | "decisionModelId">,
  capability: TStageWorkCapability,
  requested?: Partial<IOpenAIWorkModelSelection>,
): (Partial<IOpenAIWorkModelSelection> & { provider?: "openai" }) | undefined {
  if (capability === "decision" && stage.decisionModelId) {
    return { modelId: stage.decisionModelId };
  }
  const mainCapability = stage.output === "image" ? "image" : "text";
  if (capability !== mainCapability) {
    return undefined;
  }
  const configured = stage.provider;
  if (!configured) {
    return requested;
  }
  if (
    !OPEN_AI_WORK_MODELS[mainCapability].some((id) => id === configured.modelId)
  )
    return configured;
  const model = openAIStageTextModel(configured.modelId);
  if (model) {
    return {
      ...configured,
      provider: "openai",
      reasoning: configured.reasoning ?? model.reasoning,
    };
  }
  return { ...configured, provider: "openai" };
}

export function stageWorkCapabilities(
  stage: Pick<IFunnelStage, "output" | "operations">,
): TStageWorkCapability[] {
  const main = stage.output === "image" ? "image" : "text";
  return [
    ...new Set<TStageWorkCapability>([
      main,
      ...(stage.operations ?? [])
        .filter(
          (operation) =>
            operation !== "vision" && operation !== "transcription",
        )
        .map((operation) => operationCapabilities[operation]),
    ]),
  ];
}

export type TActorKind = z.infer<typeof actorKindSchema>;
export type TEvidenceKind = z.infer<typeof evidenceKindSchema>;
export type TTaskOutcome = z.infer<typeof outcomeSchema>;
