import {
  sendWork,
  fitTextWork,
  supportsWorkReplyImage,
  estimateWork,
  estimateWorkWithFiles,
  ProviderOutcomeUnknown,
  type IWorkRequest,
} from "./work-request";
const request: IWorkRequest = {
  provider: "openrouter",
  model: "test/chat",
  capability: "text",
  messages: [{ role: "user", content: "Привет" }],
  maxOutputTokens: 64,
  inputUsdPerMillion: "2",
  outputUsdPerMillion: "4",
};
function network(body: unknown, status = 200) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  return {
    calls,
    fetch: (async (input, init) => {
      calls.push({ url: String(input), init });
      return Response.json(body, { status });
    }) as typeof fetch,
  };
}
const usage = {
  prompt_tokens: 8,
  completion_tokens: 2,
  cost: 0.006,
  cost_details: { upstream_inference_cost: 5 },
};
const payload = {
  id: "generation-418",
  usage,
  choices: [{ message: { content: "Ответ" } }],
};

it.each(["gpt-5.5-pro", "gpt-5.4-pro-2026-03-05", "gpt-5.2-pro"])(
  "routes a plain reply on %s through Responses",
  async (model) => {
    const api = network({
      id: "resp_pro",
      status: "completed",
      output: [
        {
          type: "message",
          content: [{ type: "output_text", text: "Ответ" }],
        },
      ],
      usage: { input_tokens: 8, output_tokens: 2 },
    });
    const result = await sendWork(
      { ...request, provider: "openai", model, reasoning: "high" },
      "runtime-sentinel",
      api.fetch,
    );
    expect(api.calls.map(({ url }) => url)).toEqual([
      "https://api.openai.com/v1/responses",
    ]);
    expect(JSON.parse(String(api.calls[0].init?.body))).toMatchObject({
      model,
      reasoning: { effort: "high" },
      max_output_tokens: 64,
    });
    expect(result.text).toBe("Ответ");
  },
);

it.each(["openai", "openrouter"] as const)(
  "uses native tools with a separately billed %s completion",
  async (provider) => {
    const tools = [
      {
        type: "function" as const,
        function: {
          name: "inventory",
          description: "Read stock",
          parameters: { type: "object", properties: {} },
        },
      },
    ];
    const call = {
      id: "one",
      type: "function",
      function: { name: "inventory", arguments: "{}" },
    };
    const api = network(
      provider === "openai"
        ? {
            id: "resp_1",
            status: "completed",
            output: [
              {
                id: "rs_1",
                type: "reasoning",
                encrypted_content: "opaque",
                summary: [],
              },
              {
                id: "fc_1",
                type: "function_call",
                call_id: "one",
                name: "inventory",
                arguments: "{}",
              },
            ],
            usage: {
              input_tokens: 8,
              output_tokens: 2,
              input_tokens_details: { cached_tokens: 4 },
            },
          }
        : {
            ...payload,
            choices: [{ message: { tool_calls: [call] } }],
          },
    );
    const withTools = {
      ...request,
      provider,
      reasoning: "high" as const,
      tools,
      stageClarification: "What next?",
      actions: [{ id: "next", instruction: "Advance" }],
    };
    expect(estimateWork(withTools).input).toBeGreaterThan(
      estimateWork(request).input,
    );
    const issued = await sendWork(withTools, "runtime-sentinel", api.fetch);
    expect(issued.toolCalls).toEqual([call]);
    expect(issued.usage.inputTokens).toBe(8);
    const body = JSON.parse(String(api.calls[0].init?.body));
    expect(body).toMatchObject({
      tools:
        provider === "openai"
          ? [{ type: "function", ...tools[0].function, strict: false }]
          : tools,
      tool_choice: "auto",
      parallel_tool_calls: false,
    });
    expect(body).not.toHaveProperty("response_format");
    if (provider === "openai") {
      expect(api.calls[0].url).toBe("https://api.openai.com/v1/responses");
      expect(body).toMatchObject({
        store: false,
        reasoning: { effort: "high" },
        include: ["reasoning.encrypted_content"],
      });
      const next = network({
        id: "resp_2",
        status: "completed",
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  decision: {
                    kind: "advance",
                    actionId: "next",
                    reply: "In stock",
                  },
                }),
              },
            ],
          },
        ],
        usage: {
          input_tokens: 20,
          input_tokens_details: { cached_tokens: 5 },
          output_tokens: 4,
        },
      });
      const final = await sendWork(
        {
          ...withTools,
          model: "gpt-6.2-astra",
          tools: undefined,
          cachedInputUsdPerMillion: "1",
          toolHistory: [
            { role: "assistant", content: "", tool_calls: issued.toolCalls },
            { role: "tool", tool_call_id: "one", content: "12 items" },
          ],
          responseStates: { one: issued.responseState! },
        },
        "runtime-sentinel",
        next.fetch,
      );
      const nextBody = JSON.parse(String(next.calls[0].init?.body));
      expect(nextBody).toMatchObject({
        text: {
          format: {
            type: "json_schema",
            strict: true,
            name: "crm_stage_decision",
          },
        },
        reasoning: { effort: "high" },
      });
      expect(nextBody.input.slice(-3)).toEqual([
        {
          type: "reasoning",
          id: "rs_1",
          encrypted_content: "opaque",
          summary: [],
        },
        {
          type: "function_call",
          id: "fc_1",
          call_id: "one",
          name: "inventory",
          arguments: "{}",
        },
        { type: "function_call_output", call_id: "one", output: "12 items" },
      ]);
      expect(nextBody).not.toHaveProperty("tools");
      expect(final).toMatchObject({
        text: "In stock",
        actionId: "next",
        usage: { inputTokens: 20, outputTokens: 4, usd: "0.000051" },
      });
    }
  },
);
it("bills cached Astra input at the cached rate and reasoning tokens within completion usage", async () => {
  const api = network({
    ...payload,
    usage: {
      prompt_tokens: 3000,
      prompt_tokens_details: { cached_tokens: 2000, cache_write_tokens: 500 },
      completion_tokens: 500,
    },
  });
  const result = await sendWork(
    {
      ...request,
      provider: "openai",
      model: "gpt-6.2-astra",
      inputUsdPerMillion: "8",
      cachedInputUsdPerMillion: "0.40",
      cacheWriteUsdPerMillion: "10",
      outputUsdPerMillion: "40",
    },
    "runtime-sentinel",
    api.fetch,
  );
  expect(Number(result.usage.usd)).toBe(0.0298);
});
it.each(["openrouter", "openai"] as const)(
  "sends explicit reasoning effort in the %s chat format",
  async (provider) => {
    const api = network(payload);
    await sendWork(
      { ...request, provider, reasoning: "high" },
      "runtime-sentinel",
      api.fetch,
    );
    const body = JSON.parse(String(api.calls[0].init?.body));
    if (provider === "openrouter") {
      expect(body.reasoning).toEqual({ effort: "high" });
      expect(body).not.toHaveProperty("reasoning_effort");
    } else {
      expect(body.reasoning_effort).toBe("high");
      expect(body).not.toHaveProperty("reasoning");
    }
  },
);
it.each([
  { provider: "openrouter", capability: "text" },
  { provider: "openai", capability: "text" },
  { provider: "openrouter", capability: "decision", reasoning: "high" },
  { provider: "openai", capability: "compression", reasoning: "high" },
] as const)(
  "uses the provider's default for $provider $capability without an explicit reply effort",
  async (options) => {
    const api = network(payload);
    await sendWork({ ...request, ...options }, "runtime-sentinel", api.fetch);
    const body = JSON.parse(String(api.calls[0].init?.body));
    expect(body).not.toHaveProperty("reasoning");
    expect(body).not.toHaveProperty("reasoning_effort");
  },
);
it("returns only a scoped cart proposal and waits for buyer confirmation before a transition", async () => {
  const offerId = "7eb8b248-6354-4fb0-befe-3a4fd8904f96";
  const currencyId = "09a5d52e-b82a-4f72-a50b-804e6217a50d";
  const selection = { offerId, currencyId, quantity: 3 };
  const run = async (cartSelection: unknown) => {
    const api = network({
      ...payload,
      choices: [
        {
          message: {
            content: JSON.stringify({
              reply: "Подготовить корзину?",
              actionId: "next",
              cartSelection,
            }),
          },
        },
      ],
    });
    const result = await sendWork(
      {
        ...request,
        actions: [{ id: "next", instruction: "Continue" }],
        cartOffers: [{ offerId, prices: [{ currencyId }] }],
      },
      "runtime-sentinel",
      api.fetch,
    );
    expect(
      JSON.parse(String(api.calls[0].init?.body)).response_format.type,
    ).toBe("json_object");
    return result;
  };
  expect((await run(selection)).cartSelection).toEqual(selection);
  for (const invalid of [
    { ...selection, currencyId: offerId },
    { ...selection, offerId: currencyId },
    { ...selection, quantity: 0 },
  ]) {
    const result = await run(invalid);
    expect(result.cartSelection).toBeUndefined();
    expect(result.actionId).toBeUndefined();
  }
  expect((await run(selection)).actionId).toBeUndefined();
  expect((await run(null)).actionId).toBe("next");
});
it.each(["openrouter", "openai"] as const)(
  "lets %s choose the output length when a direct message has a fixed hold",
  async (provider) => {
    const api = network(payload);
    const result = await sendWork(
      { ...request, provider, maxOutputTokens: undefined },
      "runtime-sentinel",
      api.fetch,
    );
    const body = JSON.parse(String(api.calls[0].init?.body));
    expect(body).not.toHaveProperty("max_tokens");
    expect(body).not.toHaveProperty("max_completion_tokens");
    expect(body).not.toHaveProperty("max_output_tokens");
    expect(result.text).toBe("Ответ");
    expect(result.usage.outputTokens).toBe(2);
  },
);
it("uses the selected OpenRouter key, caps generation and records billed credits", async () => {
  const api = network(payload);
  const work = await sendWork(request, "runtime-sentinel", api.fetch);
  expect(api.calls).toHaveLength(1);
  expect(new Headers(api.calls[0].init?.headers).get("Authorization")).toBe(
    "Bearer runtime-sentinel",
  );
  expect(JSON.parse(String(api.calls[0].init?.body))).toMatchObject({
    max_tokens: 64,
    provider: {
      allow_fallbacks: false,
      max_price: { prompt: 2, completion: 4 },
    },
  });
  expect(work.usage).toMatchObject({ usd: "0.006", basis: "provider" });
});
it("records the OpenAI estimate against its own price snapshot", async () => {
  const api = network(payload);
  const result = await sendWork(
    { ...request, provider: "openai", clientRequestId: "attempt-418" },
    "runtime-sentinel",
    api.fetch,
  );
  expect(api.calls[0].url).toBe("https://api.openai.com/v1/chat/completions");
  expect(
    new Headers(api.calls[0].init?.headers).get("X-Client-Request-Id"),
  ).toBe("attempt-418");
  expect(JSON.parse(String(api.calls[0].init?.body))).toMatchObject({
    max_completion_tokens: 64,
    service_tier: "default",
    store: false,
  });
  expect(result.usage).toEqual({
    usd: "0.000024",
    inputTokens: 8,
    outputTokens: 2,
    basis: "rate-card",
  });
  expect(estimateWork(request).input).toBeGreaterThanOrEqual(
    Buffer.byteLength("Привет"),
  );
});
it("uses a current-stage clarification when the model did not apply a transition", async () => {
  const run = async (actionId: string | null, clarification?: string) => {
    const api = network({
      ...payload,
      choices: [
        {
          message: {
            content: JSON.stringify({
              reply: "Please upload the brand font.",
              actionId,
              clarification,
            }),
          },
        },
      ],
    });
    return sendWork(
      {
        ...request,
        actions: [{ id: "next", instruction: "Colors were supplied" }],
        stageClarification:
          "Please clarify the missing details for the colors stage.",
      },
      "runtime-sentinel",
      api.fetch,
    );
  };
  await expect(run(null)).resolves.toMatchObject({
    text: "Please clarify the missing details for the colors stage.",
    actionId: undefined,
  });
  await expect(run(null, "What is the accent color?")).resolves.toMatchObject({
    text: "What is the accent color?",
    actionId: undefined,
  });
  await expect(run("next", "")).resolves.toMatchObject({
    text: "Please upload the brand font.",
    actionId: "next",
  });
});
it("constrains an OpenAI stage decision to the published action or a clarification", async () => {
  const run = async (decision: object) => {
    const api = network({
      ...payload,
      choices: [{ message: { content: JSON.stringify({ decision }) } }],
    });
    const work = await sendWork(
      {
        ...request,
        provider: "openai",
        model: "gpt-4.1-mini-2025-04-14",
        actions: [
          { id: "ready", instruction: "One coherent image size was supplied" },
        ],
        stageClarification: "What size should the image be?",
        stageAccepted: "Details received.",
      },
      "runtime-sentinel",
      api.fetch,
    );
    const format = JSON.parse(String(api.calls[0].init?.body)).response_format;
    expect(format.type).toBe("json_schema");
    expect(format.json_schema.strict).toBe(true);
    expect(
      format.json_schema.schema.properties.decision.anyOf[0].properties.actionId
        .enum,
    ).toEqual(["ready"]);
    return work;
  };
  await expect(
    run({ kind: "advance", actionId: "ready", reply: "" }),
  ).resolves.toMatchObject({
    text: "Details received.",
    actionId: "ready",
  });
  await expect(
    run({ kind: "clarify", clarification: "One size or aspect ratio?" }),
  ).resolves.toMatchObject({
    text: "One size or aspect ratio?",
    actionId: undefined,
  });
  await expect(
    run({
      kind: "advance",
      actionId: "unpublished",
      reply: "Please generate now.",
    }),
  ).resolves.toMatchObject({
    text: "What size should the image be?",
    actionId: undefined,
  });
});
it("retains evidence of an unknown generation and never retries it", async () => {
  const api = network(
    { id: "provider-ref", error: { message: "unavailable" } },
    502,
  );
  await expect(
    sendWork(request, "runtime-sentinel", api.fetch),
  ).rejects.toMatchObject({ requestId: "provider-ref" });
  expect(api.calls).toHaveLength(1);
  const incomplete = network({
    ...payload,
    usage: { prompt_tokens: 8, completion_tokens: 2 },
  });
  await expect(
    sendWork(request, "runtime-sentinel", incomplete.fetch),
  ).rejects.toBeInstanceOf(ProviderOutcomeUnknown);
});

it("reserves the low-detail image input and rejects unsupported models before transmission", async () => {
  const withImage: IWorkRequest = {
    ...request,
    provider: "openai",
    model: "gpt-6.2-astra",
    replyImage: Uint8Array.of(0xff, 0xd8, 0xff),
  };
  const plain = estimateWork({ ...withImage, replyImage: undefined });
  expect(estimateWork(withImage).input - plain.input).toBe(4096);
  expect(estimateWork(withImage).usd.gt(plain.usd)).toBe(true);
  expect(
    supportsWorkReplyImage({
      ...withImage,
      provider: "openrouter",
      model: "openai/gpt-4.1-mini",
    }),
  ).toBe(true);
  const api = network(payload);
  const unsupported = { ...withImage, model: "text-only" };
  expect(supportsWorkReplyImage(unsupported)).toBe(false);
  await expect(sendWork(unsupported, "test", api.fetch)).rejects.toThrow(
    "Invalid text reply image",
  );
  expect(api.calls).toHaveLength(0);
});

const imageData =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAH+XbeQAAAAASUVORK5CYII=";
const uploads = [
  {
    name: "photo.png",
    mimeType: "image/png",
    bytes: Uint8Array.from(Buffer.from(imageData, "base64")),
  },
  {
    name: "terms.pdf",
    mimeType: "application/pdf",
    bytes: Uint8Array.of(3, 4),
  },
  {
    name: "notes.TXT",
    mimeType: "application/octet-stream",
    bytes: new TextEncoder().encode("Клиент"),
  },
];
const bounded = { maxCostUsd: "1.5", maxInputTokens: 10000 };

describe("saved web pages in model conversations", () => {
  // Given a saved page larger than the context, when an employee receives
  // the file, the estimate and transport must use the same complete article.
  const source = `<html><head><style>.x { color: red }</style></head>
    <body><nav>Menu</nav><article><header><h1>News &amp; notes</h1></header>
    <script>${"tracking();".repeat(22000)}</script><p hidden>hidden</p>
    <h2>Release</h2><p>See <a href="/news">updates</a>.</p>
    <pre>first
  second</pre><p>Last paragraph.</p></article><footer>Footer</footer></body></html>`;
  const input = {
    ...request,
    ...bounded,
    inputFiles: [
      { name: "page.htm", mimeType: "text/html", bytes: Buffer.from(source) },
    ],
  };

  it("keeps bulky page scripts out of the employee's million-token context", async () => {
    const page = source.replace("tracking", "tracking".repeat(9000));
    const api = network(payload);
    await sendWork(
      {
        ...input,
        maxInputTokens: 922000,
        inputFiles: [{ ...input.inputFiles[0], bytes: Buffer.from(page) }],
      },
      "key",
      api.fetch,
    );
    const text = JSON.parse(String(api.calls[0].init?.body)).messages[0]
      .content[1].text;
    expect(text).toContain("Last paragraph.");
    expect(text).not.toContain("tracking");
  });

  it("keeps structure and links without uploading the scripts or changing the stored file", async () => {
    const api = network(payload);
    const estimate = estimateWork(input);
    expect(estimate.input).toBeLessThan(input.maxInputTokens);
    await sendWork(input, "key", api.fetch);
    const body = JSON.parse(String(api.calls[0].init?.body));
    const attachment = body.messages[0].content[1].text;
    expect(attachment).toContain("# News & notes");
    expect(attachment).toContain("## Release");
    expect(attachment).toContain("updates (/news)");
    expect(attachment).toContain("first\n  second");
    expect(attachment).toContain("Last paragraph.");
    expect(attachment).not.toMatch(/tracking|Menu|Footer|hidden|color: red/);
    expect(estimate.input - estimateWork(request).input).toBe(
      Buffer.byteLength(attachment) - 1 + 64,
    );
    expect(input.inputFiles[0].bytes.toString()).toBe(source);
  });

  it.each([false, true])(
    "keeps the referent of a follow-up through discovery and generation (actual overflow %s)",
    async (overflow) => {
      const work: IWorkRequest = {
        ...request,
        provider: "openai",
        model: "gpt-4.1-mini",
        maxInputTokens: 50000,
        messages: [
          { role: "system", content: "Optional reference: cover K27" },
          { role: "user", content: "Old task" },
          { role: "assistant", content: "Old response" },
          { role: "user", content: "Write about webpack" },
          { role: "assistant", content: "Saved the draft of Turbopack" },
          { role: "user", content: "опубликуй её" },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "guide",
              description: "x".repeat(30000),
              parameters: { type: "object" },
            },
          },
        ],
        toolHistory: [
          {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id: "g",
                type: "function",
                function: { name: "guide", arguments: "{}" },
              },
            ],
          },
          { role: "tool", tool_call_id: "g", content: "y".repeat(20000) },
        ],
      };
      const original = work.messages;
      work.messages = fitTextWork(work, 50000, new Set());
      const counted: unknown[][] = [];
      const estimate = await estimateWorkWithFiles(
        work,
        "fixture",
        async (_url, init) => {
          counted.push(JSON.parse(String(init.body)).input);
          return Response.json({
            object: "response.input_tokens",
            input_tokens: overflow && counted.length === 1 ? 51000 : 10712,
          });
        },
        async (messages) => {
          expect(overflow).toBe(true);
          expect(messages[1].content).toContain("Old response");
          expect(messages[1].content).not.toContain("опубликуй");
          return "Old task resolved";
        },
      );
      expect(counted[0]?.slice(0, original.length)).toEqual(original);
      expect(estimate.input).toBe(10712);
      const api = network({
        id: "resp",
        status: "completed",
        output: [
          { type: "message", content: [{ type: "output_text", text: "Done" }] },
        ],
        usage: { input_tokens: 10712, output_tokens: 2 },
      });
      await sendWork(
        { ...work, ...("toolContext" in estimate ? estimate.toolContext : {}) },
        "fixture",
        api.fetch,
      );
      const sent = JSON.parse(String(api.calls[0].init?.body)).input;
      expect(sent).toEqual(counted.at(-1));
      expect(sent.slice(0, -2)).toEqual(
        overflow
          ? [
              original[0],
              {
                role: "assistant",
                content: expect.stringContaining("Old task resolved"),
              },
              ...original.slice(-3),
            ]
          : original,
      );
      expect(sent.at(-1)).toMatchObject({
        type: "function_call_output",
        call_id: "g",
      });
      expect(work.messages).toEqual(original);
    },
  );

  it("refuses to fit a tool result by silently losing the previous exchange on local counting", async () => {
    const work: IWorkRequest = {
      ...request,
      maxInputTokens: 500,
      messages: [
        { role: "system", content: "Store employee" },
        { role: "user", content: "Find my store" },
        { role: "assistant", content: "One match, Blue Store" },
        { role: "user", content: "What is its slug?" },
      ],
      toolHistory: [
        {
          role: "assistant",
          content: "",
          tool_calls: [
            {
              id: "find",
              type: "function",
              function: { name: "stores", arguments: "{}" },
            },
          ],
        },
        { role: "tool", tool_call_id: "find", content: "data".repeat(150) },
      ],
    };
    const messages = fitTextWork(work, 500, new Set());
    expect(messages).toEqual(work.messages);
    const estimate = await estimateWorkWithFiles({ ...work, messages }, "key");
    expect(estimate.input).toBeGreaterThan(500);
  });

  it("recounts complete recent calls without dropping the user request or changing the replay history", async () => {
    const work: IWorkRequest = {
      ...request,
      provider: "openai",
      model: "gpt-4.1-mini",
      maxInputTokens: 1000,
      toolHistory: ["older", "newer"].flatMap(
        (id): NonNullable<IWorkRequest["toolHistory"]> => [
          {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id,
                type: "function",
                function: { name: "lookup", arguments: "{}" },
              },
            ],
          },
          { role: "tool", tool_call_id: id, content: "result ".repeat(500) },
        ],
      ),
      responseStates: {
        older: { callItemId: "fc_old", reasoning: [] },
        newer: {
          callItemId: "fc_new",
          reasoning: [
            { type: "reasoning", id: "rs_new", encrypted_content: "opaque" },
          ],
        },
      },
    };
    const counted: unknown[][] = [];
    const reserve = await estimateWorkWithFiles(
      work,
      "key",
      async (_url, init) => {
        counted.push(JSON.parse(String(init.body)).input);
        return Response.json({
          object: "response.input_tokens",
          input_tokens: counted.length === 1 ? 1500 : 840,
        });
      },
      async (messages) => {
        expect(messages[1].content).toContain("older");
        expect(messages[1].content).not.toContain("opaque");
        return "First lookup done";
      },
    );
    expect(reserve.input).toBe(840);
    expect(counted).toHaveLength(3);
    expect(counted[2]).toMatchObject([
      {
        role: "assistant",
        content: expect.stringContaining("First lookup done"),
      },
      { role: "user", content: request.messages[0].content },
      { type: "reasoning", id: "rs_new" },
      { type: "function_call", id: "fc_new", call_id: "newer" },
      { type: "function_call_output", call_id: "newer" },
    ]);
    if (!("toolContext" in reserve))
      throw new Error("Missing fitted tool history");
    expect(Object.keys(reserve.toolContext.responseStates!)).toEqual(["newer"]);
    expect(work.toolHistory).toHaveLength(4);
    expect(Object.keys(work.responseStates!)).toEqual(["older", "newer"]);
    const api = network({
      id: "resp_fitted",
      status: "completed",
      output: [
        { type: "message", content: [{ type: "output_text", text: "Ready" }] },
      ],
      usage: { input_tokens: 840, output_tokens: 10 },
    });
    await sendWork({ ...work, ...reserve.toolContext }, "key", api.fetch);
    expect(JSON.parse(String(api.calls[0].init?.body)).input).toEqual(
      counted[2],
    );
  });

  it("counts the actual Responses input when tool data pushes the byte estimate over budget", async () => {
    const work: IWorkRequest = {
      ...input,
      provider: "openai",
      model: "gpt-4.1-mini",
      tools: [
        {
          type: "function",
          function: { name: "schema", parameters: { type: "object" } },
        },
      ],
      toolHistory: [
        {
          role: "assistant",
          content: "",
          tool_calls: [
            {
              id: "read",
              type: "function",
              function: { name: "schema", arguments: "{}" },
            },
          ],
        },
        { role: "tool", tool_call_id: "read", content: "field ".repeat(1900) },
      ],
    };
    expect(estimateWork(work).input).toBeGreaterThan(input.maxInputTokens);
    const count = network({
      object: "response.input_tokens",
      input_tokens: 2300,
    });
    const reserve = await estimateWorkWithFiles(work, "key", count.fetch);
    expect(reserve.input).toBe(2300);
    const api = network({
      id: "resp-article",
      status: "completed",
      output: [
        { type: "message", content: [{ type: "output_text", text: "ready" }] },
      ],
      usage: { input_tokens: 2300, output_tokens: 10 },
    });
    await sendWork(work, "key", api.fetch);
    expect(count.calls[0].url).toBe(
      "https://api.openai.com/v1/responses/input_tokens",
    );
    const counted = JSON.parse(String(count.calls[0].init?.body));
    const sent = JSON.parse(String(api.calls[0].init?.body));
    expect(counted.input).toEqual(sent.input);
    expect(counted.tools).toEqual(sent.tools);
  });

  it.each([
    "<article><p>Inspect this source</p></article>",
    `<script>${"x".repeat(12000)}</script>`,
  ])(
    "preserves source files when no conversion is needed or no article is readable",
    async (html) => {
      const api = network(payload);
      await sendWork(
        {
          ...input,
          inputFiles: [{ ...input.inputFiles[0], bytes: Buffer.from(html) }],
        },
        "key",
        api.fetch,
      );
      expect(
        JSON.parse(String(api.calls[0].init?.body)).messages[0].content[1].text,
      ).toBe("page.htm\n" + html);
    },
  );
});

it.each(["text", "decision"] as const)(
  "sends all original inputs in a single OpenAI Responses %s request and bills returned usage",
  async (capability) => {
    const api = network({
      id: "resp-uploads",
      status: "completed",
      output: [
        { type: "message", content: [{ type: "output_text", text: "ready" }] },
      ],
      usage: { input_tokens: 2000, output_tokens: 100 },
    });
    const withFiles = {
      ...request,
      ...bounded,
      provider: "openai" as const,
      model: "gpt-4.1-mini",
      capability,
      inputFiles: uploads,
    };
    const count = network({
      object: "response.input_tokens",
      input_tokens: 2000,
    });
    const reserve = await estimateWorkWithFiles(withFiles, "key", count.fetch);
    expect(reserve.input).toBe(2000);
    expect(reserve.usd.toFixed()).toBe("0.004256");
    expect(count.calls).toHaveLength(1);
    expect(count.calls[0].url).toBe(
      "https://api.openai.com/v1/responses/input_tokens",
    );
    const result = await sendWork(withFiles, "key", api.fetch);
    expect(api.calls).toHaveLength(1);
    expect(api.calls[0].url).toBe("https://api.openai.com/v1/responses");
    const body = JSON.parse(String(api.calls[0].init?.body));
    expect(JSON.parse(String(count.calls[0].init?.body)).input).toEqual(
      body.input,
    );
    expect(body.input[0].content).toEqual([
      { type: "input_text", text: "Привет" },
      {
        type: "input_image",
        detail: "auto",
        image_url: "data:image/png;base64," + imageData,
      },
      {
        type: "input_file",
        filename: "terms.pdf",
        file_data: "data:application/pdf;base64,AwQ=",
      },
      {
        type: "input_file",
        filename: "notes.TXT",
        file_data:
          "data:text/plain;base64," + Buffer.from("Клиент").toString("base64"),
      },
    ]);
    expect(result.usage).toEqual({
      inputTokens: 2000,
      outputTokens: 100,
      usd: "0.0044",
      basis: "rate-card",
    });
  },
);

it("sends native OpenRouter files, audio and video to the selected model without an OCR fallback", async () => {
  const api = network(payload);
  const inputFiles = [
    ...uploads,
    { name: "question.wav", mimeType: "audio/wav", bytes: Uint8Array.of(5) },
    { name: "example.mp4", mimeType: "video/mp4", bytes: Uint8Array.of(6) },
    {
      name: "notes-utf16.txt",
      mimeType: "text/plain",
      bytes: Uint8Array.of(0xff, 0xfe, 65, 0),
    },
  ];
  const result = await sendWork(
    { ...request, ...bounded, inputFiles },
    "key",
    api.fetch,
  );
  expect(api.calls).toHaveLength(1);
  const body = JSON.parse(String(api.calls[0].init?.body));
  expect(body.plugins).toEqual([
    { id: "file-parser", pdf: { engine: "native" } },
  ]);
  expect(body.messages[0].content).toEqual([
    { type: "text", text: "Привет" },
    {
      type: "image_url",
      image_url: { detail: "auto", url: "data:image/png;base64," + imageData },
    },
    {
      type: "file",
      file: {
        filename: "terms.pdf",
        file_data: "data:application/pdf;base64,AwQ=",
      },
    },
    { type: "text", text: "notes.TXT\nКлиент" },
    { type: "input_audio", input_audio: { format: "wav", data: "BQ==" } },
    { type: "video_url", video_url: { url: "data:video/mp4;base64,Bg==" } },
    {
      type: "file",
      file: {
        filename: "notes-utf16.txt",
        file_data: "data:text/plain;base64,//5BAA==",
      },
    },
  ]);
  expect(result.usage.usd).toBe("0.006");
});

it("preserves a direct OpenAI audio rate separately from text and rejects an unpriced modality before network", async () => {
  const file = {
    name: "message.wav",
    mimeType: "audio/wav",
    bytes: Uint8Array.of(1),
  };
  const api = network({
    ...payload,
    usage: {
      prompt_tokens: 100,
      completion_tokens: 2,
      prompt_tokens_details: { audio_tokens: 80 },
    },
  });
  const withAudio = {
    ...request,
    ...bounded,
    provider: "openai" as const,
    model: "audio-model",
    inputFiles: [file],
  };
  await expect(sendWork(withAudio, "key", api.fetch)).rejects.toMatchObject({
    model: "audio-model",
    filename: "message.wav",
  });
  expect(api.calls).toHaveLength(0);
  const result = await sendWork(
    { ...withAudio, inputAudioUsdPerMillion: "10" },
    "key",
    api.fetch,
  );
  expect(result.usage.usd).toBe("0.000848");
  expect(api.calls).toHaveLength(1);
});

it("returns the affected file and model for rejected native content without exposing provider messages", async () => {
  const api = network(
    {
      error: {
        message: "Unsupported file format; confidential credential",
        param: "messages[0].content[2]",
      },
    },
    400,
  );
  await expect(
    sendWork({ ...request, ...bounded, inputFiles: uploads }, "key", api.fetch),
  ).rejects.toMatchObject({
    filename: "terms.pdf",
    model: "test/chat",
    message: "Model test/chat cannot process attachment terms.pdf",
  });
  expect(api.calls).toHaveLength(1);
});

it("estimates documented image patch pricing locally and stops when document counting is unavailable", async () => {
  const direct: IWorkRequest = {
    ...request,
    provider: "openai",
    model: "gpt-4.1-mini",
    ...bounded,
  };
  const api = network({ error: { message: "Service unavailable" } }, 503);
  const base = estimateWork(direct);
  const photo = await estimateWorkWithFiles(
    { ...direct, inputFiles: [uploads[0]] },
    "key",
    api.fetch,
  );
  expect(photo.input - base.input).toBe(64 + "photo.png".length + 2);
  expect(api.calls).toHaveLength(0);
  await expect(
    estimateWorkWithFiles(
      { ...direct, inputFiles: [uploads[1]] },
      "key",
      api.fetch,
    ),
  ).rejects.toThrow("token count unavailable");
  expect(api.calls).toHaveLength(1);
  expect(api.calls[0].url).toBe(
    "https://api.openai.com/v1/responses/input_tokens",
  );
});

describe("direct OpenAI Decisions", () => {
  const decisionRequest: IWorkRequest = {
    ...request,
    provider: "openai",
    model: "gpt-6-luna",
    capability: "decision",
    decision: {
      name: "stage_progress",
      instructions: "Which outcome is supported?",
      choices: [
        {
          value: "advance",
          description: "Stage complete",
          result: '{"complete":true}',
        },
        {
          value: "stay",
          description: "More work needed",
          result: '{"complete":false}',
        },
      ],
    },
    inputUsdPerMillion: "0.10",
    cachedInputUsdPerMillion: "0.05",
    cacheWriteUsdPerMillion: "0.20",
    outputUsdPerMillion: "0",
  };
  const makeNetwork = (answer: unknown) =>
    jest.fn(async () =>
      Response.json(
        {
          model: "gpt-6-luna",
          answers: [answer],
          usage: {
            input_tokens: 100,
            input_tokens_details: { cached_tokens: 20, cache_write_tokens: 10 },
            output_tokens: 0,
          },
        },
        { headers: { "x-request-id": "req_test" } },
      ),
    );
  it("sends a bounded choice and records the model verdict, cached tokens and request ID", async () => {
    const answer = {
      type: "choice",
      name: "stage_progress",
      choice: "advance",
      probabilities: [
        { value: "advance", probability: 1 },
        { value: "stay", probability: 0 },
      ],
      confidence: 1,
    };
    const network = makeNetwork(answer);
    const response = await sendWork(decisionRequest, "key", network);
    expect(network).toHaveBeenCalledWith(
      "https://api.openai.com/v1/decisions",
      expect.objectContaining({
        body: JSON.stringify({
          model: "gpt-6-luna",
          input: decisionRequest.messages,
          questions: [
            {
              type: "choice",
              name: "stage_progress",
              instructions: "Which outcome is supported?",
              choices: [
                { value: "advance", description: "Stage complete" },
                { value: "stay", description: "More work needed" },
              ],
            },
          ],
        }),
      }),
    );
    expect(response).toMatchObject({
      text: '{"complete":true}',
      decisionAnswer: answer,
      providerRequestId: "req_test",
      usage: {
        inputTokens: 100,
        outputTokens: 0,
        usd: "0.00001",
        basis: "rate-card",
      },
    });
  });
  it("records provider refusal as a billed answer without issuing any stage verdict", async () => {
    const answer = { type: "refusal", name: "stage_progress" };
    expect(
      await sendWork(decisionRequest, "key", makeNetwork(answer)),
    ).toMatchObject({ text: "", decisionAnswer: answer });
  });
  it.each([
    ['{ "response":"revise", "complete":false }', ""],
    ['{ "complete": true }', '{"complete":true}'],
  ])(
    "constrains a legacy JSON decision to the offered choices: %s",
    async (content, expected) => {
      const api = network({ ...payload, choices: [{ message: { content } }] });
      const answer = await sendWork(
        { ...decisionRequest, model: "gpt-4.1-mini" },
        "key",
        api.fetch,
      );
      expect(answer.text).toBe(expected);
      expect(answer.usage.inputTokens).toBe(usage.prompt_tokens);
    },
  );
  it("rejects a verdict outside the supplied options", async () => {
    await expect(
      sendWork(
        decisionRequest,
        "key",
        makeNetwork({
          type: "choice",
          name: "stage_progress",
          choice: "cancel",
          probabilities: [],
          confidence: 1,
        }),
      ),
    ).rejects.toBeInstanceOf(ProviderOutcomeUnknown);
  });
});

// Given a long agent conversation, the provider determines when a summary is needed.
// The current instruction, latest exchange, and original replay history survive the handoff.
describe("Agent context budget", () => {
  const prior: IWorkRequest["messages"] = Array.from(
    { length: 1000 },
    (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "project " + i }),
  );
  const work: IWorkRequest = {
    ...request,
    provider: "openai",
    model: "gpt-6.2-astra",
    maxInputTokens: 10000,
    messages: [
      { role: "system", content: "Keep store scope" },
      ...prior,
      { role: "user", content: "Continue project 3" },
    ],
  };
  const counts = (...values: number[]) =>
    jest.fn(async () =>
      Response.json({
        object: "response.input_tokens",
        input_tokens: values.shift(),
      }),
    );
  it("splits oversized input on complete turns when the provider rejects counting the whole history", async () => {
    const recounted = counts(15000, 7900, 8100, 605);
    let initial = true;
    const summarize = jest.fn(async (messages: IWorkRequest["messages"]) => {
      const { previous, historyFragment } = JSON.parse(messages[1].content);
      const records = historyFragment
        .split("\n")
        .map((line: string) => JSON.parse(line));
      expect(records[0].role).toBe("user");
      expect(records.at(-1).role).toBe("assistant");
      return [previous, records[0].content, records.at(-1).content]
        .join(" ")
        .trim();
    });
    const result = await estimateWorkWithFiles(
      work,
      "fixture",
      async () => {
        if (initial) {
          initial = false;
          return Response.json(
            { error: { code: "context_length_exceeded" } },
            { status: 400 },
          );
        }
        return recounted();
      },
      summarize,
    );
    expect(summarize).toHaveBeenCalledTimes(2);
    expect(result.input).toBe(605);
    expect(result).toHaveProperty(
      "toolContext.checkpoint.summary",
      "project 0 project 499 project 500 project 997",
    );
  });
  it("starts a handoff for a single large prior exchange before the physical limit", async () => {
    const workPair = {
      ...work,
      messages: [
        { role: "user" as const, content: "draft ".repeat(2000) },
        { role: "assistant" as const, content: "Saved draft 17" },
        work.messages.at(-1)!,
      ],
    };
    const result = await estimateWorkWithFiles(
      workPair,
      "fixture",
      counts(9000, 8000, 250),
      async () => "Draft 17",
    );
    expect(result).toHaveProperty("toolContext.messages", [
      expect.objectContaining({ content: expect.stringContaining("Draft 17") }),
      work.messages.at(-1),
    ]);
    expect(result.input).toBe(250);
  });
  it("keeps all 1,001 messages when exact input is one token below the threshold", async () => {
    const summarize = jest.fn();
    const messages = fitTextWork(work, 10000, new Set());
    expect(messages).toEqual(work.messages);
    const result = await estimateWorkWithFiles(
      work,
      "fixture",
      counts(8499),
      summarize,
    );
    expect(result.input).toBe(8499);
    expect(result).not.toHaveProperty("toolContext");
    expect(summarize).not.toHaveBeenCalled();
  });

  it("summarizes at 85%, reuses unchanged prefixes and invalidates a checkpoint after an edit", async () => {
    const summarize = jest.fn(async (messages: IWorkRequest["messages"]) => {
      expect(messages[1].content).toContain("project 997");
      expect(messages[1].content).not.toContain("Keep store scope");
      return "Project 3 is open";
    });
    const first = await estimateWorkWithFiles(
      work,
      "fixture",
      counts(8500, 8200, 300),
      summarize,
    );
    if (!("toolContext" in first)) throw new Error("Missing context");
    const { checkpoint, messages } = first.toolContext;
    expect(messages).toEqual([
      work.messages[0],
      {
        role: "assistant",
        content: expect.stringContaining("Project 3 is open"),
      },
      ...work.messages.slice(-3),
    ]);
    expect(first.input).toBe(300);
    expect(checkpoint?.length).toBe(998);
    const next = await estimateWorkWithFiles(
      { ...work, checkpoint },
      "fixture",
      counts(400),
      summarize,
    );
    expect(next.input).toBe(400);
    expect(next).toHaveProperty("toolContext.checkpoint", checkpoint);
    expect(summarize).toHaveBeenCalledTimes(1);
    const edited = structuredClone(work);
    edited.messages[1].content = "Correction";
    const fresh = await estimateWorkWithFiles(
      { ...edited, checkpoint },
      "fixture",
      counts(8499),
      summarize,
    );
    expect(fresh).not.toHaveProperty("toolContext");
    expect(edited.messages).toHaveLength(1002);
  });

  it("never substitutes a blank handoff or silently discards history after a failed provider call", async () => {
    await expect(
      estimateWorkWithFiles(
        work,
        "fixture",
        counts(12000, 8200),
        async () => "  ",
      ),
    ).rejects.toThrow("empty context summary");
    await expect(
      estimateWorkWithFiles(work, "fixture", counts(12000, 8200), async () => {
        throw new Error("Payment denied");
      }),
    ).rejects.toThrow("Payment denied");
    const current = {
      ...work,
      messages: [{ role: "user" as const, content: "a".repeat(22000) }],
    };
    const summarize = jest.fn();
    const result = await estimateWorkWithFiles(
      current,
      "fixture",
      counts(20100),
      summarize,
    );
    expect(result.input).toBeGreaterThan(current.maxInputTokens!);
    expect(summarize).not.toHaveBeenCalled();
    expect(current.messages[0].content).toHaveLength(22000);
  });

  it.each([
    [272000, 1, 1],
    [272001, 2, 1.5],
  ])(
    "charges the whole Astra request at %i input tokens",
    async (input, multiplier, outputMultiplier) => {
      const call = {
        ...work,
        inputUsdPerMillion: "8",
        cachedInputUsdPerMillion: "0.4",
        cacheWriteUsdPerMillion: "10",
        outputUsdPerMillion: "40",
        maxInputTokens: 922000,
        messages: [{ role: "user" as const, content: "x".repeat(280000) }],
      };
      const estimate = await estimateWorkWithFiles(
        call,
        "fixture",
        counts(input),
      );
      const api = network({
        id: "long",
        status: "completed",
        output: [
          { type: "message", content: [{ type: "output_text", text: "Done" }] },
        ],
        usage: {
          input_tokens: input,
          output_tokens: 30,
          input_tokens_details: { cached_tokens: 100, cache_write_tokens: 10 },
        },
      });
      const result = await sendWork(call, "fixture", api.fetch);
      expect(Number(result.usage.usd)).toBeCloseTo(
        (((input - 110) * 8 + 100 * 0.4 + 10 * 10) * multiplier +
          30 * 40 * outputMultiplier) /
          1e6,
        10,
      );
      expect(estimate.usd.toNumber()).toBeCloseTo(
        (input * 10 * multiplier + 64 * 40 * outputMultiplier) / 1e6,
        10,
      );
    },
  );
});
