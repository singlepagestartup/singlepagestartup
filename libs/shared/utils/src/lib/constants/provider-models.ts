export const providerReasoningEffortValues = [
  "max",
  "xhigh",
  "high",
  "medium",
  "low",
  "minimal",
  "none",
] as const;

export type TProviderReasoningEffort =
  (typeof providerReasoningEffortValues)[number];

export const OPEN_AI_STAGE_DECISION_MODEL = "gpt-6-luna";

export const OPEN_AI_STAGE_TEXT_DEFAULT = {
  modelId: "gpt-6.2-astra",
  reasoning: "high",
} as const;
export const OPEN_AI_STAGE_TEXT_SOL = {
  modelId: "gpt-6.2-sol",
  reasoning: "medium",
} as const;
export const OPEN_AI_STAGE_TEXT_MODELS = [
  OPEN_AI_STAGE_TEXT_DEFAULT,
  OPEN_AI_STAGE_TEXT_SOL,
] as const;
export const OPEN_AI_STAGE_TEXT_MODEL_LABEL = "GPT-6.2 Astra";
export const OPEN_AI_STAGE_TEXT_REASONING = ["medium", "high"] as const;

interface IOpenAIWorkModel {
  modelIds: readonly string[];
  name: string;
  shutdownDate?: string;
}

export interface IOpenAIWorkTextModel extends IOpenAIWorkModel {
  inputUsdPerMillion: string;
  outputUsdPerMillion: string;
  cachedInputUsdPerMillion?: string;
  cacheWriteUsdPerMillion?: string;
  responsesOnly?: true;
  contextWindow: number;
  maxInputTokens?: number;
  longContextPricing?: true;
}

export const CHAT_CONTEXT_TARGET = 1_000_000;
export const CHAT_COMPACTION_THRESHOLD = 0.85;
export const OPEN_AI_LONG_INPUT_THRESHOLD = 272_000;

const largeWindow = {
  contextWindow: 1_050_000,
  longContextPricing: true,
} as const;
const largeInput = { ...largeWindow, maxInputTokens: 922_000 };
const standardWindow = { contextWindow: 400_000, maxInputTokens: 272_000 };

// Standard short-context rates. Apply the long-input tariff to the full request.
// https://developers.openai.com/api/docs/models/all
// https://developers.openai.com/api/docs/pricing
export const OPEN_AI_WORK_TEXT_MODELS: readonly IOpenAIWorkTextModel[] = [
  {
    modelIds: [OPEN_AI_STAGE_TEXT_DEFAULT.modelId],
    ...largeInput,
    name: OPEN_AI_STAGE_TEXT_MODEL_LABEL,
    inputUsdPerMillion: "8",
    outputUsdPerMillion: "40",
    cachedInputUsdPerMillion: "0.40",
    cacheWriteUsdPerMillion: "10",
  },
  {
    modelIds: ["gpt-6.3-astra"],
    ...largeInput,
    name: "GPT-6.3 Astra",
    inputUsdPerMillion: "8",
    outputUsdPerMillion: "40",
    cachedInputUsdPerMillion: "0.40",
    cacheWriteUsdPerMillion: "10",
  },
  {
    modelIds: [OPEN_AI_STAGE_TEXT_SOL.modelId],
    ...largeInput,
    name: "GPT-6.2 Sol",
    inputUsdPerMillion: "2",
    outputUsdPerMillion: "10",
    cachedInputUsdPerMillion: "0.10",
    cacheWriteUsdPerMillion: "2.50",
  },
  {
    modelIds: ["gpt-6.1-terra"],
    ...largeInput,
    name: "GPT-6.1 Terra",
    inputUsdPerMillion: "1",
    outputUsdPerMillion: "5",
    cachedInputUsdPerMillion: "0.05",
    cacheWriteUsdPerMillion: "1.25",
  },
  {
    modelIds: [OPEN_AI_STAGE_DECISION_MODEL],
    ...largeInput,
    name: "GPT-6 Luna",
    inputUsdPerMillion: "0.10",
    outputUsdPerMillion: "0.50",
    cachedInputUsdPerMillion: "0.01",
    cacheWriteUsdPerMillion: "0.125",
  },
  {
    modelIds: ["gpt-6-astra"],
    ...largeInput,
    name: "GPT-6 Astra",
    inputUsdPerMillion: "10",
    outputUsdPerMillion: "50",
    cachedInputUsdPerMillion: "1",
    cacheWriteUsdPerMillion: "12.50",
  },
  {
    modelIds: ["gpt-6.1-sol"],
    ...largeInput,
    name: "GPT-6.1 Sol",
    inputUsdPerMillion: "2",
    outputUsdPerMillion: "10",
    cachedInputUsdPerMillion: "0.10",
    cacheWriteUsdPerMillion: "2.50",
  },
  {
    modelIds: ["gpt-6-sol"],
    ...largeInput,
    name: "GPT-6 Sol",
    inputUsdPerMillion: "2",
    outputUsdPerMillion: "10",
    cachedInputUsdPerMillion: "0.20",
    cacheWriteUsdPerMillion: "2.50",
  },
  {
    modelIds: ["gpt-5.6-sol"],
    ...largeInput,
    name: "GPT-5.6 Sol",
    inputUsdPerMillion: "5",
    outputUsdPerMillion: "30",
    cachedInputUsdPerMillion: "0.50",
    cacheWriteUsdPerMillion: "6.25",
  },
  {
    modelIds: ["gpt-5.6-terra"],
    ...largeInput,
    name: "GPT-5.6 Terra",
    inputUsdPerMillion: "2",
    outputUsdPerMillion: "12",
    cachedInputUsdPerMillion: "0.20",
    cacheWriteUsdPerMillion: "2.50",
  },
  {
    modelIds: ["gpt-5.6-luna"],
    ...largeInput,
    name: "GPT-5.6 Luna",
    inputUsdPerMillion: "0.20",
    outputUsdPerMillion: "1.20",
    cachedInputUsdPerMillion: "0.02",
    cacheWriteUsdPerMillion: "0.25",
  },
  {
    modelIds: ["gpt-5.5", "gpt-5.5-2026-04-23"],
    ...largeWindow,
    name: "GPT-5.5",
    inputUsdPerMillion: "5",
    outputUsdPerMillion: "30",
    cachedInputUsdPerMillion: "0.50",
  },
  {
    modelIds: ["gpt-5.5-pro", "gpt-5.5-pro-2026-04-23"],
    ...largeWindow,
    name: "GPT-5.5 Pro",
    inputUsdPerMillion: "30",
    outputUsdPerMillion: "180",
    responsesOnly: true,
  },
  {
    modelIds: ["gpt-5.4", "gpt-5.4-2026-03-05"],
    ...largeWindow,
    name: "GPT-5.4",
    inputUsdPerMillion: "2.50",
    outputUsdPerMillion: "15",
    cachedInputUsdPerMillion: "0.25",
  },
  {
    modelIds: ["gpt-5.4-pro", "gpt-5.4-pro-2026-03-05"],
    ...largeWindow,
    name: "GPT-5.4 Pro",
    inputUsdPerMillion: "30",
    outputUsdPerMillion: "180",
    responsesOnly: true,
  },
  {
    modelIds: ["gpt-5.4-mini", "gpt-5.4-mini-2026-03-17"],
    ...standardWindow,
    name: "GPT-5.4 mini",
    inputUsdPerMillion: "0.75",
    outputUsdPerMillion: "4.50",
    cachedInputUsdPerMillion: "0.075",
  },
  {
    modelIds: ["gpt-5.4-nano", "gpt-5.4-nano-2026-03-17"],
    ...standardWindow,
    name: "GPT-5.4 nano",
    inputUsdPerMillion: "0.20",
    outputUsdPerMillion: "1.25",
    cachedInputUsdPerMillion: "0.02",
    shutdownDate: "2027-04-01",
  },
  {
    modelIds: ["gpt-5.3-codex"],
    ...standardWindow,
    name: "GPT-5.3-Codex",
    inputUsdPerMillion: "1.75",
    outputUsdPerMillion: "14",
    cachedInputUsdPerMillion: "0.175",
    responsesOnly: true,
    shutdownDate: "2027-04-01",
  },
  {
    modelIds: ["gpt-5.2", "gpt-5.2-2025-12-11"],
    contextWindow: 400_000,
    name: "GPT-5.2",
    inputUsdPerMillion: "1.75",
    outputUsdPerMillion: "14",
    cachedInputUsdPerMillion: "0.175",
  },
  {
    modelIds: ["gpt-5.2-pro", "gpt-5.2-pro-2025-12-11"],
    contextWindow: 400_000,
    name: "GPT-5.2 Pro",
    inputUsdPerMillion: "21",
    outputUsdPerMillion: "168",
    responsesOnly: true,
  },
  {
    modelIds: ["gpt-5.1", "gpt-5.1-2025-11-13"],
    contextWindow: 400_000,
    name: "GPT-5.1",
    inputUsdPerMillion: "1.25",
    outputUsdPerMillion: "10",
    cachedInputUsdPerMillion: "0.125",
    shutdownDate: "2027-04-01",
  },
  {
    modelIds: ["gpt-5", "gpt-5-2025-08-07"],
    ...standardWindow,
    name: "GPT-5",
    inputUsdPerMillion: "1.25",
    outputUsdPerMillion: "10",
    cachedInputUsdPerMillion: "0.125",
    shutdownDate: "2026-12-11",
  },
  {
    modelIds: ["gpt-5-mini", "gpt-5-mini-2025-08-07"],
    ...standardWindow,
    name: "GPT-5 mini",
    inputUsdPerMillion: "0.25",
    outputUsdPerMillion: "2",
    cachedInputUsdPerMillion: "0.025",
    shutdownDate: "2026-12-11",
  },
  {
    modelIds: ["gpt-5-nano", "gpt-5-nano-2025-08-07"],
    ...standardWindow,
    name: "GPT-5 nano",
    inputUsdPerMillion: "0.05",
    outputUsdPerMillion: "0.40",
    cachedInputUsdPerMillion: "0.005",
    shutdownDate: "2026-12-11",
  },
  {
    modelIds: ["gpt-5-pro", "gpt-5-pro-2025-10-06"],
    contextWindow: 400_000,
    name: "GPT-5 pro",
    inputUsdPerMillion: "15",
    outputUsdPerMillion: "120",
    responsesOnly: true,
    shutdownDate: "2026-12-11",
  },
  {
    modelIds: ["gpt-4.1", "gpt-4.1-2025-04-14"],
    contextWindow: 1_047_576,
    name: "GPT-4.1",
    inputUsdPerMillion: "2",
    outputUsdPerMillion: "8",
    cachedInputUsdPerMillion: "0.50",
    shutdownDate: "2027-01-14",
  },
  {
    modelIds: ["gpt-4.1-mini", "gpt-4.1-mini-2025-04-14"],
    contextWindow: 1_047_576,
    name: "GPT-4.1 mini",
    inputUsdPerMillion: "0.40",
    outputUsdPerMillion: "1.60",
    cachedInputUsdPerMillion: "0.10",
    shutdownDate: "2027-01-14",
  },
  {
    modelIds: ["gpt-4o", "gpt-4o-2024-08-06", "gpt-4o-2024-11-20"],
    contextWindow: 128_000,
    name: "GPT-4o",
    inputUsdPerMillion: "2.50",
    outputUsdPerMillion: "10",
    cachedInputUsdPerMillion: "1.25",
    shutdownDate: "2027-01-14",
  },
  {
    modelIds: ["gpt-4o-mini", "gpt-4o-mini-2024-07-18"],
    contextWindow: 128_000,
    name: "GPT-4o mini",
    inputUsdPerMillion: "0.15",
    outputUsdPerMillion: "0.60",
    cachedInputUsdPerMillion: "0.075",
    shutdownDate: "2027-01-14",
  },
  {
    modelIds: ["chat-latest"],
    ...standardWindow,
    name: "Chat Latest",
    inputUsdPerMillion: "5",
    outputUsdPerMillion: "30",
    cachedInputUsdPerMillion: "0.50",
  },
];

export const OPEN_AI_IMAGE_WORK_DEFAULT = "gpt-image-2.5-flare-2026-09-08";
export const OPEN_AI_IMAGE_WORK_RATES = {
  textInputUsdPerMillion: "5",
  imageInputUsdPerMillion: "8",
  imageOutputUsdPerMillion: "30",
} as const;
interface IOpenAIWorkImageModel extends IOpenAIWorkModel {
  openRouterId: string;
}

export const OPEN_AI_WORK_IMAGE_MODELS: readonly IOpenAIWorkImageModel[] = [
  {
    modelIds: [OPEN_AI_IMAGE_WORK_DEFAULT, "gpt-image-2.5-flare"],
    openRouterId: "openai/gpt-image-2.5-flare",
    name: "GPT-Image-2.5 Flare",
  },
  {
    modelIds: ["gpt-image-2.6-sunburst"],
    openRouterId: "openai/gpt-image-2.6-sunburst",
    name: "GPT-Image-2.6 Sunburst",
  },
  {
    modelIds: ["gpt-image-2.6-flare"],
    openRouterId: "openai/gpt-image-2.6-flare",
    name: "GPT-Image-2.6 Flare",
  },
  {
    modelIds: ["gpt-image-2.5-sunburst", "gpt-image-2.5-sunburst-2026-09-08"],
    openRouterId: "openai/gpt-image-2.5-sunburst",
    name: "GPT-Image-2.5 Sunburst",
  },
  {
    modelIds: ["gpt-image-2", "gpt-image-2-2026-04-21"],
    openRouterId: "openai/gpt-image-2",
    name: "GPT-Image-2",
    shutdownDate: "2027-02-10",
  },
];

export const OPEN_AI_WORK_MODELS = {
  text: OPEN_AI_WORK_TEXT_MODELS.flatMap(({ modelIds }) => modelIds),
  image: OPEN_AI_WORK_IMAGE_MODELS.flatMap(({ modelIds }) => modelIds),
};

// Explicit equivalents used across the direct API and OpenRouter.
// https://openrouter.ai/api/v1/models/openai/gpt-4.1-mini/endpoints
// https://openrouter.ai/api/v1/models/openai/gpt-image-2.5-flare/endpoints
// https://developers.openai.com/api/docs/models/gpt-5.6-sol
export const PROVIDER_MODEL_FAVORITE_ALIASES: Readonly<Record<string, string>> =
  {
    "openai/gpt-4.1-mini-2025-04-14": "openai/gpt-4.1-mini",
    "openai/gpt-image-2.5-flare-2026-09-08": "openai/gpt-image-2.5-flare",
    "openai/gpt-image-2.5-flare-20260908": "openai/gpt-image-2.5-flare",
    "openai/gpt-image-2.5-sunburst-2026-09-08": "openai/gpt-image-2.5-sunburst",
    "openai/gpt-image-2-2026-04-21": "openai/gpt-image-2",
    "openai/gpt-5.6": "openai/gpt-5.6-sol",
  };

interface IOpenAIChatReasoning {
  modelIds: readonly string[];
  supportedEfforts: readonly TProviderReasoningEffort[];
  defaultEffort: TProviderReasoningEffort | null;
}

const lowToMax = ["max", "xhigh", "high", "medium", "low"] as const;
const noneToXHigh = ["xhigh", "high", "medium", "low", "none"] as const;

// Reasoning controls for direct text work and published snapshots.
// https://developers.openai.com/api/docs/models/all
export const OPEN_AI_CHAT_REASONING: readonly IOpenAIChatReasoning[] = [
  {
    modelIds: ["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6-astra"],
    supportedEfforts: lowToMax,
    defaultEffort: null,
  },
  {
    modelIds: ["gpt-6.1-sol"],
    supportedEfforts: lowToMax,
    defaultEffort: "medium",
  },
  {
    modelIds: [
      "gpt-6.1-terra",
      "gpt-6-sol",
      "gpt-6-luna",
      "gpt-5.6",
      "gpt-5.6-sol",
      "gpt-5.6-terra",
      "gpt-5.6-luna",
    ],
    supportedEfforts: [...lowToMax, "none"],
    defaultEffort: "medium",
  },
  {
    modelIds: ["gpt-5.5", "gpt-5.5-2026-04-23"],
    supportedEfforts: noneToXHigh,
    defaultEffort: "medium",
  },
  {
    modelIds: ["gpt-5.5-pro", "gpt-5.5-pro-2026-04-23"],
    supportedEfforts: ["xhigh", "high", "medium"],
    defaultEffort: "high",
  },
  {
    modelIds: ["gpt-5.4-pro", "gpt-5.4-pro-2026-03-05"],
    supportedEfforts: ["xhigh", "high", "medium"],
    defaultEffort: "medium",
  },
  {
    modelIds: ["gpt-5.2-pro", "gpt-5.2-pro-2025-12-11"],
    supportedEfforts: ["xhigh", "high", "medium"],
    defaultEffort: null,
  },
  {
    modelIds: [
      "gpt-5.4",
      "gpt-5.4-2026-03-05",
      "gpt-5.4-mini",
      "gpt-5.4-mini-2026-03-17",
      "gpt-5.4-nano",
      "gpt-5.4-nano-2026-03-17",
      "gpt-5.2",
      "gpt-5.2-2025-12-11",
    ],
    supportedEfforts: noneToXHigh,
    defaultEffort: "none",
  },
  {
    modelIds: ["gpt-5.3-codex"],
    supportedEfforts: ["xhigh", "high", "medium", "low"],
    defaultEffort: null,
  },
  {
    modelIds: ["gpt-5-pro", "gpt-5-pro-2025-10-06"],
    supportedEfforts: ["high"],
    defaultEffort: "high",
  },
  {
    modelIds: ["gpt-5.1", "gpt-5.1-2025-11-13"],
    supportedEfforts: ["high", "medium", "low", "none"],
    defaultEffort: "none",
  },
  {
    modelIds: [
      "gpt-5",
      "gpt-5-2025-08-07",
      "gpt-5-mini",
      "gpt-5-mini-2025-08-07",
      "gpt-5-nano",
      "gpt-5-nano-2025-08-07",
    ],
    supportedEfforts: ["high", "medium", "low", "minimal"],
    defaultEffort: "medium",
  },
  {
    modelIds: ["o3", "o3-2025-04-16", "o4-mini", "o4-mini-2025-04-16"],
    supportedEfforts: ["high", "medium", "low"],
    defaultEffort: "medium",
  },
];
