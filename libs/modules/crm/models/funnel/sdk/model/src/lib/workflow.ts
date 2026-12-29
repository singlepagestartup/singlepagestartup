import { z } from "zod";
import {
  stageIdSchema,
  stageSchema,
  type IFunnelStage,
  type TEvidenceKind,
} from "@sps/crm/models/stage/sdk/model/src/lib/workflow";
export * from "@sps/crm/models/stage/sdk/model/src/lib/workflow";

export const funnelKindSchema = z.enum([
  "consultation",
  "individual-service",
  "physical-order",
]);

export const funnelDefinitionSchema = z.object({
  initialStageId: stageIdSchema,
  applicability: z.string().trim().max(4000).optional(),
  goal: z.string().trim().max(4000).optional(),
  maintenanceSourceId: z.uuid().optional(),
  stages: z.array(stageSchema).min(1).max(100),
});

export const funnelBindingsSchema = z.object({
  formIds: z.array(z.uuid()).max(100).default([]),
});

export interface IFunnelDefinition extends z.infer<
  typeof funnelDefinitionSchema
> {}

export const systemEvidence: ReadonlySet<TEvidenceKind> = new Set([
  "external-event",
  "delivery",

  "file-access",
  "order-created",
]);

export function hasOngoingChat(definition: IFunnelDefinition) {
  return definition.stages.some(
    (stage) => !stage.archived && stage.ongoingChat,
  );
}

export function serviceFunnelAssignee(definition: IFunnelDefinition) {
  const subjects = new Set(
    definition.stages
      .filter((stage) => !stage.archived)
      .map((stage) => stage.defaultAssigneeSubjectId),
  );
  return subjects.size === 1 ? subjects.values().next().value : undefined;
}

export function stageCompletionCondition(stage: IFunnelStage) {
  return (
    stage.evidenceInstruction?.trim() ||
    (stage.invoiceAfterResult
      ? "The buyer has paid the order invoice."
      : undefined)
  );
}

export function canInvoiceApprovedResult(previous?: IFunnelStage) {
  return (
    (previous?.output === "image" || previous?.output === "pdf") &&
    !previous.invoiceAfterResult &&
    !previous.behavior
  );
}

export function linearFunnelDefinition(
  definition: IFunnelDefinition,
): IFunnelDefinition {
  return {
    ...definition,
    initialStageId:
      definition.stages.find((stage) => !stage.archived)?.id ??
      definition.initialStageId,
    stages: definition.stages.map((stage) => {
      const { behavior, ...fields } = stage;
      const waiting =
        stageCompletionCondition(stage) && !stage.waiting?.deadlineSeconds
          ? {
              expectedEvent: "message" as const,
              reminderSeconds: [12 * 3600, 24 * 3600],
              deadlineSeconds: 48 * 3600,
              completionEvidence: [],
            }
          : stage.waiting;
      return { ...fields, actions: [], ...(waiting && { waiting }) };
    }),
  };
}
export interface IFunnelBindings extends z.infer<typeof funnelBindingsSchema> {}
export type TFunnelKind = z.infer<typeof funnelKindSchema>;
export const pageInputSchema = z.object({
  limit: z.number().int().min(1).max(100).optional(),
  cursor: z.string().trim().min(1).max(256).optional(),
});

export interface IPageInput extends z.infer<typeof pageInputSchema> {}
export interface IPage<T> {
  items: T[];
  nextCursor: string | null;
}

export const saveFunnelSchema = z.object({
  funnelId: z.uuid().optional(),
  expectedRevision: z.number().int().positive().optional(),
  name: z.string().trim().min(1).max(150),
  kind: funnelKindSchema,
  definition: funnelDefinitionSchema,
  bindings: funnelBindingsSchema.default({
    formIds: [],
  }),
});
const editFunnelIdentitySchema = z.object({
  funnelId: z.uuid(),
  expectedRevision: z.number().int().positive(),
});
export const funnelEditCommandsFor = <T extends z.ZodRawShape>(scope: T) => {
  const editFunnelScopeSchema = editFunnelIdentitySchema.extend(scope);
  return [
    z.object({
      kind: z.literal("save-funnel-settings"),
      funnel: editFunnelScopeSchema
        .extend({
          name: saveFunnelSchema.shape.name,
          applicability: funnelDefinitionSchema.shape.applicability,
          goal: funnelDefinitionSchema.shape.goal,
          serviceAssigneeId: z.uuid().optional(),
          maintenanceSourceId: z.uuid().nullable().optional(),
        })
        .strict(),
    }),
    z.object({
      kind: z.literal("save-funnel-stage"),
      funnel: editFunnelScopeSchema
        .extend({
          stage: stageSchema,
        })
        .strict(),
    }),
    z.object({
      kind: z.literal("move-funnel-stage"),
      funnel: editFunnelScopeSchema
        .extend({ stageId: stageIdSchema, targetStageId: stageIdSchema })
        .strict(),
    }),
    z.object({
      kind: z.literal("delete-funnel-stage"),
      funnel: editFunnelScopeSchema
        .extend({
          stageId: stageIdSchema,
          targetStageId: stageIdSchema.optional(),
        })
        .strict(),
    }),
  ] as const;
};
const funnelEditCommands = funnelEditCommandsFor({});
export const funnelEditCommandSchema = z.discriminatedUnion(
  "kind",
  funnelEditCommands,
);
export type TFunnelEditCommand = z.input<typeof funnelEditCommandSchema>;
export interface ISaveFunnel extends z.input<typeof saveFunnelSchema> {}

const pagePositionSchema = z.tuple([z.iso.datetime(), z.uuid()]);

export function readPageCursor(cursor: string) {
  const position = pagePositionSchema.safeParse(cursor.split("_"));
  if (!position.success) {
    throw new Error("Validation error. Invalid page cursor");
  }

  const [timestamp, id] = position.data;
  return { updatedAt: new Date(timestamp), id };
}

export function updatedPage<T extends { updatedAt: Date; id: string }>(
  rows: T[],
  limit: number,
): IPage<T> {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  let nextCursor: string | null = null;
  if (last && rows.length > limit) {
    nextCursor = `${last.updatedAt.toISOString()}_${last.id}`;
  }

  return { items, nextCursor };
}
