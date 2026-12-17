import {
  ProviderRejected,
  startWorkRequest,
  type TWorkRequestAuthorization,
} from "@sps/shared-third-parties";
import {
  getKnowledgeConfiguration,
  KNOWLEDGE_EMBEDDING_DIMENSIONS,
} from "../configuration";
import { createLlmGatewayNetworkError } from "../llm-gateway-error";

export interface IKnowledgeEmbeddingOptions {
  sessionId?: string;
}

export interface IKnowledgeEmbeddingClient {
  embed(input: string, options?: IKnowledgeEmbeddingOptions): Promise<number[]>;
  embedMany(
    inputs: string[],
    options?: IKnowledgeEmbeddingOptions,
  ): Promise<number[][]>;
  validateEmbedding(
    embedding: unknown,
    index?: number,
  ): asserts embedding is number[];
}

export interface LlmEmbeddingClientProps {
  baseUrl: string;
  model: string;
  dimensions?: number;
  fetcher?: typeof fetch;
}

export interface OpenRouterEmbeddingClientProps extends LlmEmbeddingClientProps {
  apiKey: TWorkRequestAuthorization;
}

interface OpenAiCompatibleEmbeddingClientProps extends LlmEmbeddingClientProps {
  headers?: Record<string, string>;
  authorization?: TWorkRequestAuthorization;
  requestBody?: Record<string, unknown>;
  requestName: string;
  providerName: string;
  failureHint: string;
  endpointPath?: string;
  verifyResponseIdentity?: boolean;
  createNetworkError: (error: unknown) => Error;
}

class OpenAiCompatibleEmbeddingClient implements IKnowledgeEmbeddingClient {
  private readonly authorization?: TWorkRequestAuthorization;
  private baseUrl: string;
  private model: string;
  private dimensions: number;
  private fetcher: typeof fetch;
  private headers: Record<string, string>;
  private requestBody: Record<string, unknown>;
  private requestName: string;
  private providerName: string;
  private failureHint: string;
  private endpointPath: string;
  private verifyResponseIdentity: boolean;
  private createNetworkError: (error: unknown) => Error;

  constructor(props: OpenAiCompatibleEmbeddingClientProps) {
    this.authorization = props.authorization;
    this.baseUrl = props.baseUrl.replace(/\/+$/, "");
    this.model = props.model;
    this.dimensions = props.dimensions || KNOWLEDGE_EMBEDDING_DIMENSIONS;
    this.fetcher = props.fetcher || fetch;
    this.headers = props.headers || {};
    this.requestBody = props.requestBody || {};
    this.requestName = props.requestName;
    this.providerName = props.providerName;
    this.failureHint = props.failureHint;
    this.endpointPath = props.endpointPath || "/v1/embeddings";
    this.verifyResponseIdentity = props.verifyResponseIdentity ?? false;
    this.createNetworkError = props.createNetworkError;
  }

  async embed(
    input: string,
    options?: IKnowledgeEmbeddingOptions,
  ): Promise<number[]> {
    try {
      const [embedding] = await this.embedMany([input], options);
      return embedding;
    } catch (cause) {
      // A search uses the server's credentials. Never interpret a provider's
      // HTTP status as an authentication failure for the caller.
      if (cause instanceof ProviderRejected && cause.status) {
        throw Object.assign(new Error(cause.message, { cause }), {
          status: 503,
        });
      }
      throw cause;
    }
  }

  async embedMany(
    inputs: string[],
    options?: IKnowledgeEmbeddingOptions,
  ): Promise<number[][]> {
    if (!inputs.length) {
      return [];
    }

    let res: Response;
    const agentAuthorization = typeof this.authorization === "function";
    let requestStarted = false;

    try {
      const send = (secret?: string) => {
        requestStarted = true;
        return this.fetcher(`${this.baseUrl}${this.endpointPath}`, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(60_000),
          headers: {
            "content-type": "application/json",
            ...this.headers,
            ...(secret && { authorization: `Bearer ${secret}` }),
            ...(options?.sessionId && { "x-session-id": options.sessionId }),
          },
          body: JSON.stringify({
            model: this.model,
            input: inputs,
            ...this.requestBody,
          }),
        });
      };
      res =
        this.authorization === undefined
          ? await send()
          : await startWorkRequest(this.authorization, send);
    } catch (error) {
      if (agentAuthorization) {
        if (!requestStarted) {
          throw new ProviderRejected(
            error instanceof ProviderRejected
              ? "Conflict error. The agent provider credential changed before Knowledge indexing."
              : "The agent could not authorize Knowledge indexing.",
          );
        }
        throw new Error(
          `${this.providerName} could not index the agent's Knowledge.`,
        );
      }
      throw this.createNetworkError(error);
    }

    if (!res.ok) {
      const rejected = [400, 401, 402, 403, 404, 413, 415, 422, 429].includes(
        res.status,
      );
      let body;
      if (rejected || this.verifyResponseIdentity || agentAuthorization) {
        await res.body?.cancel().catch(() => undefined);
      } else {
        body = await res.text();
      }
      const details = body ? ` Response: ${body.slice(0, 500)}` : "";

      const hint = agentAuthorization
        ? "Check the agent's provider connection and embedding model."
        : this.failureHint;
      const message = `${this.requestName} failed with status ${res.status}.${details} ${hint}`;
      if (rejected) {
        throw new ProviderRejected(message, res.status);
      }
      throw new Error(message);
    }

    const json = (await res.json().catch((error) => {
      if (agentAuthorization) {
        throw new Error(
          `${this.providerName} returned an invalid embedding response.`,
        );
      }
      throw error;
    })) as {
      model?: string;
      data?: {
        embedding?: number[];
        index?: number;
      }[];
    };

    const rows = Array.isArray(json?.data)
      ? json.data.slice().sort((a, b) => {
          return (a?.index ?? 0) - (b?.index ?? 0);
        })
      : [];
    if (
      this.verifyResponseIdentity &&
      (json?.model !== this.model ||
        rows.some((item, index) => item?.index !== index))
    ) {
      throw new Error(
        `${this.providerName} returned an unexpected embedding model or index order.`,
      );
    }
    const embeddings = rows.map((item) => item?.embedding || []);

    if (embeddings.length !== inputs.length) {
      throw new Error(
        `${this.providerName} returned ${embeddings.length} embeddings for ${inputs.length} inputs.`,
      );
    }

    embeddings.forEach((embedding, index) => {
      this.validateEmbedding(embedding, index);
    });

    return embeddings;
  }

  validateEmbedding(
    embedding: unknown,
    index = 0,
  ): asserts embedding is number[] {
    validateKnowledgeEmbedding(embedding, this.dimensions, index);
  }
}

export function validateKnowledgeEmbedding(
  embedding: unknown,
  dimensions: number,
  index = 0,
): asserts embedding is number[] {
  if (!Array.isArray(embedding)) {
    throw new Error(`Embedding ${index} is not an array.`);
  }

  if (embedding.length !== dimensions) {
    throw new Error(
      `Embedding ${index} has ${embedding.length} dimensions; expected ${dimensions}.`,
    );
  }

  const invalidIndex = embedding.findIndex((value) => {
    return typeof value !== "number" || !Number.isFinite(value);
  });

  if (invalidIndex !== -1) {
    throw new Error(`Embedding ${index} contains a non-numeric value.`);
  }
}

export class OpenAiEmbeddingClient extends OpenAiCompatibleEmbeddingClient {
  private static readonly batchSize = 64;
  private readonly apiKey: TWorkRequestAuthorization;

  constructor(
    props: LlmEmbeddingClientProps & { apiKey: TWorkRequestAuthorization },
  ) {
    const apiKey =
      typeof props.apiKey === "string" ? props.apiKey.trim() : props.apiKey;
    super({
      ...props,
      authorization: apiKey,
      requestBody: {
        dimensions: props.dimensions ?? KNOWLEDGE_EMBEDDING_DIMENSIONS,
        encoding_format: "float",
      },
      requestName: "OpenAI embedding request",
      providerName: "OpenAI",
      endpointPath: "/embeddings",
      failureHint: `Check OPEN_AI_API_KEY and model ${props.model}.`,
      verifyResponseIdentity: true,
      createNetworkError: (cause) =>
        new Error("OpenAI embedding request could not connect to OpenAI.", {
          cause,
        }),
    });
    this.apiKey = apiKey;
  }

  override async embedMany(
    inputs: string[],
    options?: IKnowledgeEmbeddingOptions,
  ) {
    if (inputs.length && !this.apiKey) {
      throw new ProviderRejected(
        "Configuration error. OPEN_AI_API_KEY is required when KNOWLEDGE_EMBEDDING_PROVIDER=openai.",
      );
    }
    const vectors: number[][] = [];
    for (
      let offset = 0;
      offset < inputs.length;
      offset += OpenAiEmbeddingClient.batchSize
    ) {
      const batch = inputs.slice(
        offset,
        offset + OpenAiEmbeddingClient.batchSize,
      );
      const embedded = await super.embedMany(batch, options);
      vectors.push(...embedded);
    }
    return vectors;
  }
}

export class LlmEmbeddingClient extends OpenAiCompatibleEmbeddingClient {
  constructor(props: LlmEmbeddingClientProps) {
    const baseUrl = props.baseUrl.replace(/\/+$/, "");

    super({
      ...props,
      baseUrl,
      requestName: "LLM embedding request",
      providerName: "LLM gateway",
      failureHint: `Ensure apps/llm is running and model ${props.model} is available.`,
      createNetworkError: (error) => {
        return createLlmGatewayNetworkError({
          operation: "LLM embedding request",
          baseUrl,
          model: props.model,
          error,
        });
      },
    });
  }
}

export class OpenRouterEmbeddingClient extends OpenAiCompatibleEmbeddingClient {
  constructor(props: OpenRouterEmbeddingClientProps) {
    const baseUrl = props.baseUrl.replace(/\/+$/, "");
    const apiKey =
      typeof props.apiKey === "string" ? props.apiKey.trim() : props.apiKey;

    if (!apiKey) {
      throw new Error(
        "Configuration error. OPEN_ROUTER_API_KEY is required when KNOWLEDGE_EMBEDDING_PROVIDER=openrouter.",
      );
    }

    super({
      ...props,
      baseUrl,
      authorization: apiKey,
      headers: {
        "x-title": "SinglePageStartup Knowledge",
      },
      requestBody: {
        dimensions: props.dimensions || KNOWLEDGE_EMBEDDING_DIMENSIONS,
        encoding_format: "float",
      },
      requestName: "OpenRouter embedding request",
      providerName: "OpenRouter",
      endpointPath: "/embeddings",
      failureHint: `Check OPEN_ROUTER_API_KEY and model ${props.model}.`,
      createNetworkError: (error) => {
        const message = error instanceof Error ? error.message : String(error);

        return new Error(
          `OpenRouter embedding request could not connect to OpenRouter at ${baseUrl} for model ${props.model}: ${message}`,
          { cause: error },
        );
      },
    });
  }
}

export function createKnowledgeEmbeddingClient(
  config = getKnowledgeConfiguration().embedding,
  authorization: TWorkRequestAuthorization = config.apiKey,
): IKnowledgeEmbeddingClient {
  if (config.provider === "openai") {
    return new OpenAiEmbeddingClient({
      ...config,
      baseUrl: config.url,
      apiKey: authorization,
    });
  }

  if (config.provider === "openrouter") {
    return new OpenRouterEmbeddingClient({
      baseUrl: config.url,
      model: config.model,
      dimensions: config.dimensions,
      apiKey: authorization,
    });
  }

  return new LlmEmbeddingClient({
    baseUrl: config.url,
    model: config.model,
    dimensions: config.dimensions,
  });
}
