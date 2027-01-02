import {
  CHAT_CONTEXT_TARGET,
  OPEN_AI_CHAT_REASONING,
  OPEN_AI_STAGE_TEXT_MODELS,
  OPEN_AI_WORK_IMAGE_MODELS,
  OPEN_AI_WORK_MODELS,
  OPEN_AI_WORK_TEXT_MODELS,
  PROVIDER_MODEL_FAVORITE_ALIASES,
  type TProviderReasoningEffort,
} from "../constants/provider-models";

export {
  OPEN_AI_STAGE_TEXT_DEFAULT,
  OPEN_AI_STAGE_TEXT_SOL,
  OPEN_AI_STAGE_TEXT_MODELS,
  OPEN_AI_STAGE_TEXT_MODEL_LABEL,
  OPEN_AI_STAGE_TEXT_REASONING,
  OPEN_AI_IMAGE_WORK_DEFAULT,
  OPEN_AI_IMAGE_WORK_RATES,
  OPEN_AI_WORK_IMAGE_MODELS,
  OPEN_AI_WORK_TEXT_MODELS,
  OPEN_AI_WORK_MODELS,
} from "../constants/provider-models";
export type { TProviderReasoningEffort } from "../constants/provider-models";

export interface IOpenAIWorkModelSelection {
  modelId: string;
  reasoning?: TProviderReasoningEffort;
}

export interface IProviderModelReasoning {
  defaultEffort: TProviderReasoningEffort | null;
  defaultEnabled: boolean | null;
  mandatory: boolean;
  supportedEfforts: TProviderReasoningEffort[];
  supportsMaxTokens: boolean;
}

export function openAIStageTextModel(modelId?: string) {
  return OPEN_AI_STAGE_TEXT_MODELS.find((model) => model.modelId === modelId);
}

export function providerModelDisplayName(modelId: string) {
  const nativeId = modelId.replace(/^openai\//, "");
  const image = OPEN_AI_WORK_IMAGE_MODELS.find(
    ({ modelIds, openRouterId }) =>
      openRouterId === modelId || modelIds.includes(nativeId),
  );
  return image?.name ?? openAIWorkTextModel(nativeId)?.name ?? modelId;
}

export function openAIWorkTextModel(modelId: string) {
  return OPEN_AI_WORK_TEXT_MODELS.find(({ modelIds }) =>
    modelIds.includes(modelId),
  );
}

/** The application target includes completion and reasoning tokens. */
export function workContextLimits(
  provider: string,
  model: string,
  output: number,
  configuredInput?: number,
) {
  const spec = provider === "openai" ? openAIWorkTextModel(model) : undefined;
  const window = Math.min(
    CHAT_CONTEXT_TARGET,
    spec?.contextWindow ?? (configuredInput ?? 50_000) + output,
  );
  const input = Math.min(
    window - output,
    spec?.maxInputTokens ?? window,
    configuredInput ?? window,
  );
  if (input < 1) throw new Error("Validation error. No context left for input");
  return { window, input };
}

// Shutdown dates are published by OpenAI and compared as calendar dates in UTC.
// https://developers.openai.com/api/docs/deprecations
export function isOpenAIWorkModelAvailable(modelId: string, now = new Date()) {
  const model =
    openAIWorkTextModel(modelId) ??
    OPEN_AI_WORK_IMAGE_MODELS.find(({ modelIds }) =>
      modelIds.includes(modelId),
    );
  return (
    !model?.shutdownDate || now.toISOString().slice(0, 10) < model.shutdownDate
  );
}

export function openAIWorkModelIds(
  kind: keyof typeof OPEN_AI_WORK_MODELS,
  now = new Date(),
) {
  return OPEN_AI_WORK_MODELS[kind].filter((modelId) =>
    isOpenAIWorkModelAvailable(modelId, now),
  );
}

export function openAIChatReasoning(
  modelId: string,
): IProviderModelReasoning | null {
  const model = OPEN_AI_CHAT_REASONING.find(({ modelIds }) =>
    modelIds.includes(modelId),
  );
  if (!model) {
    return null;
  }

  return {
    defaultEffort: model.defaultEffort,
    defaultEnabled: model.defaultEffort ? model.defaultEffort !== "none" : null,
    mandatory: !model.supportedEfforts.includes("none"),
    supportedEfforts: [...model.supportedEfforts],
    supportsMaxTokens: false,
  };
}

/** Shared favorite identity for legacy bare OpenAI IDs and namespaced IDs. */
export function providerModelFavoriteId(modelId: string): string {
  if (modelId === "auto" || !modelId) {
    return modelId;
  }

  const namespacedId = modelId.includes("/") ? modelId : `openai/${modelId}`;
  return PROVIDER_MODEL_FAVORITE_ALIASES[namespacedId] ?? namespacedId;
}
