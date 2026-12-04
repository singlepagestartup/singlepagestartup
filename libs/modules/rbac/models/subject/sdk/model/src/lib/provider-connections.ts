import { z } from "zod";
import { providerReasoningEffortValues } from "@sps/shared-utils";

const text = z.string().trim().min(1).max(150);
const secret = z.string().min(8).max(8192).regex(/^\S+$/);
const money = z.string().regex(/^(0|[1-9]\d{0,15})(\.\d{1,12})?$/);
const walletAmount = z.string().regex(/^(0|[1-9]\d{0,25})(\.\d{1,18})?$/);
export const PROVIDER_MODEL_SELECTION_METADATA_KEY = "provider";
export const providerModelSelection = z
  .object({
    modelId: text,
    reasoning: z.enum(providerReasoningEffortValues).optional(),
  })
  .strict()
  .refine(({ modelId, reasoning }) => modelId !== "auto" || !reasoning, {
    path: ["reasoning"],
  });
export type IProviderModelSelection = z.infer<typeof providerModelSelection>;
export const providerType = z.enum(["openrouter", "openai"]);
export const providerCapability = z.enum([
  "text",
  "decision",
  "image",
  "transcription",
  "embedding",
  "vision",
  "compression",
]);
export const providerTerms = z
  .object({
    maxInputTokens: z.number().int().min(1).max(2_000_000),
    maxOutputTokens: z.number().int().min(1).max(512_000),
    maxCostUsd: money,
    inputUsdPerMillion: money,
    inputAudioUsdPerMillion: money.optional(),
    cachedInputUsdPerMillion: money.optional(),
    cacheWriteUsdPerMillion: money.optional(),
    outputUsdPerMillion: money,
    audioUsdPerMinute: money.optional(),
    settlementCurrency: z.literal("usd"),
    workMultiplier: money,
    version: text,
  })
  .strict();
export const externalResolution = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("no-charge"), reference: text }).strict(),
  z
    .object({
      kind: z.literal("charged"),
      reference: text,
      usd: money,
      inputTokens: z.number().int().min(0).max(2_147_483_647),
      outputTokens: z.number().int().min(0).max(2_147_483_647),
    })
    .strict(),
]);
const expectedAssignment = z
  .object({ id: z.uuid(), identityId: z.uuid() })
  .strict();
const accountCommands = [
  z
    .object({
      operation: z.literal("connect"),
      storeId: z.uuid(),
      label: text,
      externalAccount: text,
      provider: providerType,
      executorId: z.uuid().optional(),
      secret,
    })
    .strict(),
  z
    .object({
      operation: z.literal("rotate"),
      storeId: z.uuid(),
      connectionId: z.uuid(),
      expectedVersion: z.uuid(),
      secret,
    })
    .strict(),
  z
    .object({
      operation: z.literal("revoke"),
      storeId: z.uuid(),
      connectionId: z.uuid(),
      expectedVersion: z.uuid(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("assign-default"),
      storeId: z.uuid(),
      connectionId: z.uuid(),
      capability: providerCapability,
      model: text,
      terms: providerTerms,
      expectedAssignment: expectedAssignment.optional(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("assign"),
      storeId: z.uuid(),
      connectionId: z.uuid(),
      assistantId: z.uuid(),
      capability: providerCapability,
      model: text,
      terms: providerTerms,
      expectedAssignment: expectedAssignment.optional(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("remove-assignment"),
      storeId: z.uuid(),
      connectionId: z.uuid(),
      assignmentId: z.uuid(),
    })
    .strict(),
] as const;
const reconcile = z.strictObject({
  operation: z.literal("reconcile"),
  resolution: externalResolution.optional(),
  storeId: z.uuid(),
  connectionId: z.uuid(),
});
const fund = z.strictObject({
  operation: z.literal("fund"),
  storeId: z.uuid(),
  connectionId: z.uuid(),
  currencyId: z.uuid(),
  taskId: z.uuid(),
  operationKey: text,
  amount: walletAmount,
});
export const reservationConnectionCommand = z.discriminatedUnion("operation", [
  ...accountCommands,
  reconcile.extend({ reservationId: z.uuid() }),
  fund.extend({ reservationId: z.uuid().optional() }),
]);
export type IReservationConnectionCommand = z.infer<
  typeof reservationConnectionCommand
>;
export const connectionCommand = z.discriminatedUnion("operation", [
  ...accountCommands,
  reconcile.extend({ executionId: z.uuid() }),
  fund.extend({ executionId: z.uuid().optional() }),
]);
export type IConnectionCommand = z.infer<typeof connectionCommand>;
export type IProviderType = z.infer<typeof providerType>;
export type IProviderCapability = z.infer<typeof providerCapability>;
export interface IProviderTerms extends Omit<
  z.infer<typeof providerTerms>,
  "settlementCurrency" | "maxCostUsd"
> {
  maxCostUsd?: string;
  settlementPolicy?: "actual-usd";
  settlementCurrency?: "usd";
  /** Serialized order tariff saved with the execution. */
  workTariff?: string;
}

export interface IProviderConnection {
  id: string;
  identityId: string;
  subjectId: string;
  ownerId: string;
  storeId: string;
  label: string;
  externalAccount: string;
  version: string;
  active: boolean;
}

export interface IProviderAssignment {
  id: string;
  subjectId: string | null;
  storeId: string;
  executorId: string;
  identityId: string;
  capability: string;
  model: string;
  terms: unknown;
}

type IWorkReceipt =
  import("@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model").IWorkReceipt;
type IReportedProviderWork = NonNullable<IWorkReceipt["providerWork"]> & {
  executionId: string;
  stepKey?: string;
  eventId?: string;
  publicationId?: string;
};
export interface IProviderAssociationSettings {
  connections: Array<
    Omit<IProviderConnection, "ownerId" | "storeId"> & {
      provider: IProviderType;
    }
  >;
  assignments: IProviderAssignment[];
}

export interface IProviderSettings extends IProviderAssociationSettings {
  nextCursor: string | null;
  assistants: Array<{ id: string; label: string }>;
  executorSubjects?: Array<{ id: string; label: string }>;
  operations: Array<
    Omit<
      IWorkReceipt,
      "providerWork" | "providerWalletId" | "fundingPrecision"
    > & {
      providerWork: IReportedProviderWork | null;
      senderWalletId: string;
      recipientWalletId: string;
      advanceRecipientWalletId: string | null;
    }
  >;
}

export interface IProviderChatModelOption {
  id: string;
  /** Favorite identity shared by equivalent model codes. Dispatch uses id. */
  canonicalId?: string;
  name: string;
  description: string;
  contextLength: number;
  inputModalities: string[];
  outputModalities: string[];
  supportedParameters: string[];
  supportsReasoning: boolean;
  reasoning: import("@sps/shared-utils").IProviderModelReasoning | null;
}

export interface IProviderChatModelGroup {
  id: "text" | "vision_file" | "image" | "audio";
  title: string;
  models: IProviderChatModelOption[];
}

export interface IProviderChatModelsResult {
  stageModelFixed?: boolean;
  stageModelId?: string;
  stageModelReasoning?: IProviderModelSelection["reasoning"];
  auto: {
    id: "auto";
    name: string;
    description: string;
  };
  groups: IProviderChatModelGroup[];
}
