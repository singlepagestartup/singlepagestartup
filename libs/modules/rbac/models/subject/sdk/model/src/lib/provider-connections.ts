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
export const providerModelBindings = z
  .array(
    z.strictObject({
      capability: providerCapability,
      model: text.refine((value) => value !== "auto"),
      terms: providerTerms.refine(
        (terms) =>
          /[1-9]/.test(terms.maxCostUsd) &&
          !terms.workMultiplier.startsWith("0"),
      ),
    }),
  )
  .max(100)
  .refine(
    (models) =>
      new Set(
        models.map(({ capability, model }) =>
          JSON.stringify([capability, model]),
        ),
      ).size === models.length,
    "Duplicate model and capability",
  );
export type IProviderModelBinding = z.infer<
  typeof providerModelBindings
>[number];
const target = { storeId: z.uuid().optional(), subjectId: z.uuid() };
const existing = {
  ...target,
  connectionId: z.uuid(),
  expectedVersion: z.uuid(),
};
export const providerConnectBody = z
  .strictObject({
    label: text,
    externalAccount: text,
    provider: providerType,
    secret,
    models: providerModelBindings.optional(),
  })
  .refine(
    ({ provider, models }) =>
      provider !== "openrouter" || Boolean(models?.length),
    {
      path: ["models"],
      message: "OpenRouter requires a model and its rates",
    },
  );
export const providerRotateBody = z.strictObject({
  expectedVersion: z.uuid(),
  provider: providerType.optional(),
  label: text.optional(),
  externalAccount: text.optional(),
  secret,
  models: providerModelBindings.optional(),
});
export const providerReconcileBody = z.strictObject({
  resolution: externalResolution.optional(),
});
export const providerFundBody = z.strictObject({
  currencyId: z.uuid(),
  operationKey: text,
  amount: walletAmount,
});

export const connectProviderInput = providerConnectBody.safeExtend(target);
export const rotateProviderInput = providerRotateBody.extend(existing);
export const revokeProviderInput = z.strictObject(existing);
const reservation = {
  storeId: z.uuid(),
  connectionId: z.uuid(),
  executionId: z.uuid(),
};
export const reconcileProviderInput = providerReconcileBody.extend(reservation);
export const fundProviderInput = providerFundBody.extend({
  ...reservation,
  taskId: z.uuid(),
});

export type IProviderConnectInput = z.infer<typeof connectProviderInput>;
export type IProviderRotateInput = z.infer<typeof rotateProviderInput>;
export type IProviderRevokeInput = z.infer<typeof revokeProviderInput>;
export type IProviderReconcileInput = z.infer<typeof reconcileProviderInput>;
export type IProviderFundInput = z.infer<typeof fundProviderInput>;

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
  /** Available only in authorized settings for one agent. */
  maskedKey?: string;
  id: string;
  identityId: string;
  subjectId: string;
  provider: IProviderType;
  models: IProviderModelBinding[];
  label: string;
  externalAccount: string;
  version: string;
  active: boolean;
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
  connections: IProviderConnection[];
}

export interface IProviderSettings extends IProviderAssociationSettings {
  nextCursor: string | null;
  assistants: Array<{ id: string; label: string }>;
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
  maxInputTokens?: number;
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
