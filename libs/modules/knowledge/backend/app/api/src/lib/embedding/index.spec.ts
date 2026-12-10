/**
 * BDD Suite: knowledge embedding client.
 *
 * Given: an LLM gateway embedding client with a mocked fetch implementation.
 * When: embedding responses are returned or rejected.
 * Then: vectors are validated before callers use them.
 */

import {
  LlmEmbeddingClient,
  OpenAiEmbeddingClient,
  OpenRouterEmbeddingClient,
} from ".";

it("sends direct embeddings with the server key, configured dimensions and verified response identity", async () => {
  const vector = [1, 2, 3];
  const fetcher = jest.fn().mockResolvedValue(
    Response.json({
      model: "text-embedding-3-large",
      data: [{ index: 0, embedding: vector }],
    }),
  );
  const client = new OpenAiEmbeddingClient({
    baseUrl: "https://api.openai.com/v1",
    model: "text-embedding-3-large",
    apiKey: "direct-fixture-key",
    dimensions: 3,
    fetcher,
  });
  await expect(client.embed("Scoped query")).resolves.toEqual(vector);
  expect(fetcher).toHaveBeenCalledWith(
    "https://api.openai.com/v1/embeddings",
    expect.objectContaining({
      headers: expect.objectContaining({
        authorization: "Bearer direct-fixture-key",
      }),
      redirect: "error",
      body: JSON.stringify({
        model: "text-embedding-3-large",
        input: ["Scoped query"],
        dimensions: 3,
        encoding_format: "float",
      }),
    }),
  );
  fetcher.mockResolvedValueOnce(
    Response.json({
      model: "wrong-model",
      data: [{ index: 0, embedding: vector }],
    }),
  );
  await expect(client.embed("Scoped query")).rejects.toThrow(
    "unexpected embedding model",
  );
});

it("checks the pinned authorization before each batch of employee embeddings", async () => {
  const model = "text-embedding-3-large";
  const fetcher = jest.fn().mockResolvedValueOnce(
    Response.json({
      model,
      data: Array.from({ length: 64 }, (_, index) => ({
        index,
        embedding: [1],
      })),
    }),
  );
  const authorize = jest
    .fn<Promise<Response>, [(secret: string) => Promise<Response>]>()
    .mockImplementationOnce((start) => start("synthetic-employee-key"))
    .mockRejectedValueOnce(new Error("Agent connection changed"));
  const client = new OpenAiEmbeddingClient({
    baseUrl: "https://api.openai.com/v1",
    model,
    dimensions: 1,
    apiKey: authorize,
    fetcher,
  });
  await expect(
    client.embedMany(Array<string>(65).fill("employee note")),
  ).rejects.toThrow();
  expect(authorize).toHaveBeenCalledTimes(2);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("requires the OpenAI key only when an embedding request is made", async () => {
  const fetcher = jest.fn();
  const client = new OpenAiEmbeddingClient({
    baseUrl: "https://api.openai.com/v1",
    model: "text-embedding-3-large",
    apiKey: "",
    fetcher,
  });
  await expect(client.embedMany([])).resolves.toEqual([]);
  await expect(client.embed("Query")).rejects.toThrow("OPEN_AI_API_KEY");
  expect(fetcher).not.toHaveBeenCalled();
});

it("discards upstream error content for an agent's OpenRouter embeddings", async () => {
  const secret = "synthetic-router-credential";
  const fetcher = jest
    .fn()
    .mockResolvedValueOnce(new Response(secret, { status: 401 }))
    .mockRejectedValueOnce(new Error(secret))
    .mockResolvedValueOnce(new Response(secret));
  const client = new OpenRouterEmbeddingClient({
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/text-embedding-3-large",
    apiKey: (start) => start(secret),
    dimensions: 1,
    fetcher,
  });
  await expect(client.embed("fixture")).rejects.toThrow(
    /^OpenRouter embedding request failed with status 401\. Check the agent's provider connection and embedding model\.$/,
  );
  await expect(client.embed("fixture")).rejects.toThrow(
    /^OpenRouter could not index the agent's Knowledge\.$/,
  );
  await expect(client.embed("fixture")).rejects.toThrow(
    /^OpenRouter returned an invalid embedding response\.$/,
  );
});

describe("knowledge embedding client", () => {
  /**
   * BDD Scenario: valid Ollama embedding response.
   *
   * Given: apps/llm returns one embedding with the configured dimensions.
   * When: the client embeds one input.
   * Then: the embedding is returned unchanged.
   */
  it("returns a valid embedding", async () => {
    const embedding = Array.from({ length: 3 }, (_, index) => index / 10);
    const fetcher = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [{ object: "embedding", embedding, index: 0 }],
        }),
        {
          status: 200,
        },
      ),
    );
    const client = new LlmEmbeddingClient({
      baseUrl: "http://llm.test",
      model: "nomic/nomic-embed-text",
      dimensions: 3,
      fetcher,
    });

    await expect(client.embed("hello")).resolves.toEqual(embedding);
    expect(fetcher).toHaveBeenCalledWith(
      "http://llm.test/v1/embeddings",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining("nomic/nomic-embed-text"),
      }),
    );
  });

  /**
   * BDD Scenario: malformed LLM gateway vector.
   *
   * Given: apps/llm returns a vector with the wrong dimension count.
   * When: the client validates the response.
   * Then: an actionable dimension error is raised.
   */
  it("rejects malformed embedding dimensions", async () => {
    const fetcher = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ embedding: [0.1, 0.2] }] }), {
        status: 200,
      }),
    );
    const client = new LlmEmbeddingClient({
      baseUrl: "http://llm.test",
      model: "nomic/nomic-embed-text",
      dimensions: 3,
      fetcher,
    });

    await expect(client.embed("hello")).rejects.toThrow("expected 3");
  });

  /**
   * BDD Scenario: non-finite embedding value.
   *
   * Given: a provider returns Infinity inside an otherwise valid vector.
   * When: the client validates the response.
   * Then: the value is rejected before pgvector persistence.
   */
  it("rejects non-finite embedding values", async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ data: [{ embedding: [0.1, Infinity, 0.3] }] }),
          { status: 200 },
        ),
      );
    const client = new LlmEmbeddingClient({
      baseUrl: "http://llm.test",
      model: "local/default-embedding",
      dimensions: 3,
      fetcher,
    });

    await expect(client.embed("hello")).rejects.toThrow("non-numeric");
  });

  /**
   * BDD Scenario: LLM gateway unavailable.
   *
   * Given: apps/llm responds with a non-2xx status.
   * When: the client embeds content.
   * Then: the error points to the local service.
   */
  it("reports unavailable LLM gateway service", async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValue(new Response("nope", { status: 503 }));
    const client = new LlmEmbeddingClient({
      baseUrl: "http://llm.test",
      model: "nomic/nomic-embed-text",
      dimensions: 3,
      fetcher,
    });

    await expect(client.embed("hello")).rejects.toThrow(
      "Ensure apps/llm is running",
    );
  });

  /**
   * BDD Scenario: LLM gateway network failure.
   *
   * Given: apps/llm is not reachable.
   * When: the client embeds content.
   * Then: the error includes the gateway URL and startup command.
   */
  it("reports embedding network failures with the target URL", async () => {
    const fetcher = jest.fn().mockRejectedValue(new Error("Unable to connect"));
    const client = new LlmEmbeddingClient({
      baseUrl: "http://llm.test/",
      model: "nomic/nomic-embed-text",
      dimensions: 3,
      fetcher,
    });

    await expect(client.embed("hello")).rejects.toThrow(
      "LLM embedding request could not connect to LLM gateway at http://llm.test",
    );
  });

  /**
   * BDD Scenario: authenticated OpenRouter embedding request.
   *
   * Given: apps/api selected an OpenRouter embedding model.
   * When: multiple chunks are embedded.
   * Then: the request includes authentication, float encoding, and 768 dimensions.
   */
  it("sends provider-specific OpenRouter request fields", async () => {
    const embeddings = [
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ];
    const fetcher = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            { embedding: embeddings[1], index: 1 },
            { embedding: embeddings[0], index: 0 },
          ],
        }),
        { status: 200 },
      ),
    );
    const client = new OpenRouterEmbeddingClient({
      baseUrl: "https://openrouter.test/api/v1/",
      model: "qwen/qwen3-embedding-8b",
      dimensions: 3,
      apiKey: "test-open-router-key",
      fetcher,
    });

    await expect(client.embedMany(["first", "second"])).resolves.toEqual(
      embeddings,
    );
    expect(fetcher).toHaveBeenCalledWith(
      "https://openrouter.test/api/v1/embeddings",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          authorization: "Bearer test-open-router-key",
        }),
      }),
    );
    const request = fetcher.mock.calls[0][1] as RequestInit;

    expect(JSON.parse(String(request.body))).toEqual({
      model: "qwen/qwen3-embedding-8b",
      input: ["first", "second"],
      dimensions: 3,
      encoding_format: "float",
    });
  });

  /**
   * BDD Scenario: missing OpenRouter credentials.
   *
   * Given: OpenRouter is selected without an API key.
   * When: the embedding client is constructed.
   * Then: it fails before any remote request can be made.
   */
  it("requires an OpenRouter API key", () => {
    expect(
      () =>
        new OpenRouterEmbeddingClient({
          baseUrl: "https://openrouter.ai/api/v1",
          model: "qwen/qwen3-embedding-8b",
          apiKey: "",
        }),
    ).toThrow("OPEN_ROUTER_API_KEY");
  });
});

it("keeps concurrent embedding sessions scoped to each request", async () => {
  const fetcher = jest.fn(
    async () =>
      new Response(JSON.stringify({ data: [{ embedding: [1, 0, 0] }] }), {
        status: 200,
      }),
  );
  const client = new OpenRouterEmbeddingClient({
    baseUrl: "https://openrouter.test/api/v1",
    model: "test",
    dimensions: 3,
    apiKey: "test",
    fetcher,
  });
  await Promise.all([
    client.embed("first", { sessionId: "thread-A" }),
    client.embed("second", { sessionId: "thread-B" }),
  ]);
  expect(
    fetcher.mock.calls.map((call: any) => call[1].headers["x-session-id"]),
  ).toEqual(["thread-A", "thread-B"]);
  expect(
    fetcher.mock.calls.every(
      (call: any) => JSON.parse(call[1].body).session_id === undefined,
    ),
  ).toBe(true);
});
