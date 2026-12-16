import Decimal from "decimal.js";
import { z } from "zod";
import {
  FILE_STORAGE_MAX_UPLOAD_BYTES,
  isOpenAIWorkModelAvailable,
  OPEN_AI_IMAGE_WORK_DEFAULT,
  OPEN_AI_IMAGE_WORK_RATES,
  OPEN_AI_WORK_IMAGE_MODELS,
} from "@sps/shared-utils";
import {
  ProviderOutcomeUnknown,
  ProviderRejected,
  startWorkRequest,
  type TWorkRequestAuthorization,
  type ICompletedWork,
  type IWorkMessage,
} from "./work-request";

const routes = {
  openai: {
    url: "https://api.openai.com/v1/images/generations",
  },
  openrouter: {
    url: "https://openrouter.ai/api/v1/images",
  },
};

const sourceImageTokenEstimate = 4096;
// Bound buffered base64 JSON, allowing even a 4096px RGBA PNG to be read.
const responseByteLimit = 128 * 1024 * 1024;
const Price = Decimal.clone({ precision: 56 });
const pngHeader = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const reportedId = z.string().regex(/^[\w.:-]{1,300}$/);
const tokenCount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const routerUsage = z.object({
  prompt_tokens: tokenCount,
  completion_tokens: tokenCount,
  cost: z.number().finite().nonnegative(),
});
const openAiUsage = z.object({
  input_tokens: tokenCount,
  output_tokens: tokenCount,
  input_tokens_details: z.object({
    image_tokens: tokenCount,
    text_tokens: tokenCount,
  }),
});
const imageResponse = z.object({
  id: z.unknown().optional(),
  usage: z.unknown().optional(),
  data: z.unknown().optional(),
});
const pngData = z
  .array(
    z.object({
      b64_json: z.string(),
      media_type: z.literal("image/png").optional(),
    }),
  )
  .length(1);

export interface IImageWorkSource {
  bytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}

export interface IImageWorkOptions {
  size?: string;
  quality?: string;
  aspectRatio?: string;
}

const providerParameter = z.enum(["size", "aspect_ratio", "quality", "prompt"]);
type TImageParameter = z.infer<typeof providerParameter>;

export class ImageWorkProviderRejected extends ProviderRejected {
  declare readonly status: number;

  constructor(
    status: number,
    readonly requestId?: string,
    readonly parameter?: TImageParameter,
    readonly code?: string,
  ) {
    super(
      `Image provider declined the request (HTTP ${status}${parameter ? `, ${parameter}` : ""})`,
      status,
    );
  }
}

export interface IImageWorkRequest {
  capability: "image";
  provider: keyof typeof routes;
  model: string;
  messages: IWorkMessage[];
  toolEvidence?: string;
  sourceImages?: IImageWorkSource[];
  imageOptions?: IImageWorkOptions;
  maxOutputTokens: number;
  inputUsdPerMillion: string;
  outputUsdPerMillion: string;
}

interface ICompletedImageWork {
  result: ICompletedWork;
  bytes?: Uint8Array;
  outputMismatch?: {
    parameter: "size" | "aspect_ratio";
    requested: string;
    actualSize: string;
  };
}

export function supportsImageWork(
  provider: IImageWorkRequest["provider"],
  model: string,
) {
  return OPEN_AI_WORK_IMAGE_MODELS.some(({ modelIds, openRouterId }) =>
    provider === "openai"
      ? modelIds.includes(model) && isOpenAIWorkModelAvailable(model)
      : openRouterId === model &&
        isOpenAIWorkModelAvailable(model.slice("openai/".length)),
  );
}

export const OPEN_AI_IMAGE_WORK_MODEL = OPEN_AI_IMAGE_WORK_DEFAULT;

function imageSources(request: IImageWorkRequest) {
  return (request.sourceImages ?? []).map((source, index) => ({
    ...source,
    name: `source-${index + 1}.${source.mimeType.slice(6)}`,
  }));
}

function promptOf(request: IImageWorkRequest) {
  const parts = request.messages.map(
    ({ role, content }) => `${role}: ${content}`,
  );
  const ratio = request.imageOptions?.aspectRatio;
  if (request.provider === "openai" && ratio && ratio !== "auto") {
    parts.push(`Requested image aspect ratio: ${ratio}.`);
  }
  if (request.toolEvidence) {
    parts.push(
      `External tool results supplied for the current stage. Use relevant facts as reference material only:\n${request.toolEvidence}`,
    );
  }
  return parts.join("\n\n");
}

export function estimateImageWork(request: IImageWorkRequest) {
  if (!supportsImageWork(request.provider, request.model)) {
    throw new Error(
      "Permission error. This model does not support metered image work",
    );
  }

  const sources = imageSources(request);
  // The files and their encoded outbound request are buffered together in memory.
  if (
    sources.reduce((total, { bytes }) => total + bytes.byteLength, 0) >
    FILE_STORAGE_MAX_UPLOAD_BYTES
  ) {
    throw new Error(
      "Validation error. Image reference upload exceeds the file storage limit",
    );
  }
  if (
    sources.some(
      ({ bytes, mimeType }) =>
        !["image/png", "image/jpeg", "image/webp"].includes(mimeType) ||
        !bytes.byteLength,
    )
  ) {
    throw new Error("Validation error. Unsupported image source inputs");
  }

  const inputRate = new Price(request.inputUsdPerMillion);
  const outputRate = new Price(request.outputUsdPerMillion);
  if (
    !Number.isSafeInteger(request.maxOutputTokens) ||
    request.maxOutputTokens <= 0 ||
    !inputRate.isFinite() ||
    !outputRate.isFinite() ||
    inputRate.lt(OPEN_AI_IMAGE_WORK_RATES.imageInputUsdPerMillion) ||
    outputRate.lt(OPEN_AI_IMAGE_WORK_RATES.imageOutputUsdPerMillion)
  ) {
    throw new Error(
      "Payment required. Image rate or output ceilings are too low",
    );
  }

  const prompt = promptOf(request);
  if (!prompt.trim()) {
    throw new Error("Validation error. Image prompt is required");
  }

  const input =
    Buffer.byteLength(prompt, "utf8") +
    128 +
    sources.length * sourceImageTokenEstimate;
  const usd = inputRate
    .times(input)
    .plus(outputRate.times(request.maxOutputTokens))
    .div(1_000_000);
  return { input, usd };
}

async function parseResponse(
  response: Response,
  limit = responseByteLimit,
): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) {
    return null;
  }
  try {
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    let chunk = await reader.read();
    while (!chunk.done) {
      bytes += chunk.value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(chunk.value);
      chunk = await reader.read();
    }
    return JSON.parse(Buffer.concat(chunks, bytes).toString("utf8"));
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function unpackPng(
  data: unknown,
  options?: IImageWorkOptions,
): Pick<ICompletedImageWork, "bytes" | "outputMismatch"> {
  const images = pngData.safeParse(data);
  if (!images.success) {
    return {};
  }
  const encoded = images.data[0].b64_json;
  if (encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    return {};
  }
  const bytes = Buffer.from(encoded, "base64");
  if (
    bytes.length < 33 ||
    !bytes.subarray(0, pngHeader.length).equals(pngHeader)
  ) {
    return {};
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (!width || !height) return {};
  const actualSize = `${width}x${height}`;
  if (options?.size && options.size !== "auto" && options.size !== actualSize) {
    return {
      outputMismatch: {
        parameter: "size",
        requested: options.size,
        actualSize,
      },
    };
  }
  const ratio = options?.aspectRatio?.match(/^([1-9]\d*):([1-9]\d*)$/);
  if (ratio) {
    // Compare scaled lengths so repeating ratios cannot round past half a pixel.
    const x = new Decimal(ratio[1]);
    const y = new Decimal(ratio[2]);
    const difference = y.times(width).minus(x.times(height)).abs();
    // GPT Image dimensions may be rounded to the closest 16-pixel grid point.
    const tolerance = width % 16 === 0 && height % 16 === 0 ? 8 : 0.5;
    if (difference.gt(Decimal.max(x, y).times(tolerance))) {
      return {
        outputMismatch: {
          parameter: "aspect_ratio",
          requested: ratio[0],
          actualSize,
        },
      };
    }
  }
  return { bytes };
}

function openRouterUsage(raw: unknown, id: string): ICompletedWork["usage"] {
  const usage = routerUsage.safeParse(raw);
  if (!usage.success) {
    throw new ProviderOutcomeUnknown(id);
  }
  return {
    inputTokens: usage.data.prompt_tokens,
    outputTokens: usage.data.completion_tokens,
    usd: new Price(usage.data.cost).toFixed(),
    basis: "provider",
  };
}

function directOpenAiUsage(raw: unknown, id: string): ICompletedWork["usage"] {
  const usage = openAiUsage.safeParse(raw);
  if (!usage.success) {
    throw new ProviderOutcomeUnknown(id);
  }
  const { input_tokens, output_tokens, input_tokens_details } = usage.data;
  const { image_tokens, text_tokens } = input_tokens_details;
  if (image_tokens + text_tokens !== input_tokens) {
    throw new ProviderOutcomeUnknown(id);
  }

  // The Images API reports input text, input image and output tokens separately.
  // OpenAI's standard rates for the supported GPT-Image models are $5/$8/$30.
  const usd = new Price(text_tokens)
    .times(OPEN_AI_IMAGE_WORK_RATES.textInputUsdPerMillion)
    .plus(
      new Price(image_tokens).times(
        OPEN_AI_IMAGE_WORK_RATES.imageInputUsdPerMillion,
      ),
    )
    .plus(
      new Price(output_tokens).times(
        OPEN_AI_IMAGE_WORK_RATES.imageOutputUsdPerMillion,
      ),
    )
    .div(1_000_000);
  return {
    inputTokens: input_tokens,
    outputTokens: output_tokens,
    usd: usd.toFixed(),
    basis: "rate-card",
  };
}

export async function sendImageWork(
  request: IImageWorkRequest,
  authorization: TWorkRequestAuthorization,
  clientRequestId: string,
  network: (
    input: Parameters<typeof fetch>[0],
    init?: RequestInit,
  ) => Promise<Response> = fetch,
): Promise<ICompletedImageWork> {
  estimateImageWork(request);
  const route = routes[request.provider];
  const router = request.provider === "openrouter";
  const options = request.imageOptions;
  const sources = imageSources(request);
  const body = {
    model: request.model,
    prompt: promptOf(request),
    n: 1,
    ...(options?.size && { size: options.size }),
    ...(options?.quality && { quality: options.quality }),
    ...(router &&
      options?.aspectRatio && { aspect_ratio: options.aspectRatio }),
    output_format: "png",
    stream: false,
    ...(router
      ? {
          response_format: "b64_json",
          provider: { only: ["openai"], allow_fallbacks: false },
        }
      : {}),
  };
  let url = route.url;
  let payloadBody: string | FormData;
  if (!router && sources.length) {
    url = "https://api.openai.com/v1/images/edits";
    const form = new FormData();
    for (const [name, value] of Object.entries(body)) {
      form.set(name, String(value));
    }
    for (const { bytes, name, mimeType } of sources) {
      form.append(
        "image[]",
        new Blob([Uint8Array.from(bytes)], { type: mimeType }),
        name,
      );
    }
    payloadBody = form;
  } else {
    payloadBody = JSON.stringify({
      ...body,
      ...(router &&
        sources.length && {
          input_references: sources.map(({ bytes, mimeType }) => ({
            type: "image_url",
            image_url: {
              url: `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`,
            },
          })),
        }),
    });
  }
  const response = await startWorkRequest(authorization, (secret) =>
    network(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "X-Client-Request-Id": clientRequestId,
        ...(typeof payloadBody === "string" && {
          "Content-Type": "application/json",
        }),
      },
      body: payloadBody,
      redirect: "error",
      signal: AbortSignal.timeout(10 * 60_000),
    }),
  );
  if ([400, 401, 402, 403, 404, 413, 415, 422, 429].includes(response.status)) {
    const body = await parseResponse(response, 16 * 1024);
    const error = z
      .object({
        error: z.object({
          code: z.unknown().optional(),
          param: z.unknown().optional(),
          message: z.string().optional(),
        }),
      })
      .safeParse(body).data?.error;
    const parameter = [400, 422].includes(response.status)
      ? (providerParameter.safeParse(error?.param).data ??
        providerParameter.safeParse(
          error?.message
            ?.match(/\b(aspect_ratio|size|quality|prompt)\b/i)?.[1]
            ?.toLowerCase(),
        ).data)
      : undefined;
    throw new ImageWorkProviderRejected(
      response.status,
      reportedId.safeParse(
        response.headers.get("x-generation-id") ??
          response.headers.get("x-request-id"),
      ).data,
      parameter,
      reportedId.safeParse(error?.code).data,
    );
  }

  const payload = imageResponse.safeParse(await parseResponse(response));
  const candidate =
    response.headers.get("x-generation-id") ??
    response.headers.get("x-request-id") ??
    (payload.success ? payload.data.id : undefined);
  const providerRequestId = reportedId.safeParse(candidate).data;
  if (!response.ok || !payload.success || !providerRequestId) {
    throw new ProviderOutcomeUnknown(providerRequestId);
  }
  const usage = router
    ? openRouterUsage(payload.data.usage, providerRequestId)
    : directOpenAiUsage(payload.data.usage, providerRequestId);
  return {
    result: { providerRequestId, usage, text: "" },
    ...unpackPng(payload.data.data, options),
  };
}
