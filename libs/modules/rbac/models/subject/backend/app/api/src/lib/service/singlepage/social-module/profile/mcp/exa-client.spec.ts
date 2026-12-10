import { ExaMcpSession, sanitizePublicSearchInput } from "./exa-client";

it("sends only bounded search terms to the fixed anonymous MCP endpoint", async () => {
  const search = {
    query: "OpenAI official image model documentation",
    type: "auto",
    numResults: 4,
    enableHighlights: true,
    highlightsMaxCharacters: 1800,
  };
  const responses: Record<string, unknown> = {
    initialize: {
      protocolVersion: "2025-03-26",
      capabilities: { tools: {} },
      serverInfo: { name: "Fixture", version: "1" },
    },
    "tools/call": {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            results: [
              {
                title: "OpenAI",
                url: "https://developers.openai.com/api/docs/guides/image-generation",
                highlights: [
                  "Sample page content. URL: https://unpublished.example.com",
                ],
              },
              {
                url: "https://127.0.0.1/secret",
                highlights: ["Skip unsafe source."],
              },
            ],
          }),
        },
      ],
    },
  };
  const calls = jest.fn();
  const request = async (
    target: Parameters<typeof fetch>[0],
    init?: RequestInit,
  ) => {
    expect(target).toBe("https://mcp.exa.ai/mcp?tools=web_search_advanced_exa");
    expect(init).toMatchObject({ redirect: "error", credentials: "omit" });
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("cookie")).toBeNull();
    if (init?.method !== "POST") {
      return new Response(null, { status: 405 });
    }
    const payload = JSON.parse(String(init.body));
    if (payload.method === "notifications/initialized") {
      return new Response(null, { status: 202 });
    }
    if (payload.method === "tools/call") {
      calls(payload.params);
      if (payload.params.arguments.query === "Independent coverage of OpenAI") {
        return Response.json({
          jsonrpc: "2.0",
          id: payload.id,
          result: {
            isError: true,
            content: [{ type: "text", text: "Rate limited" }],
          },
        });
      }
    }
    return Response.json({
      jsonrpc: "2.0",
      id: payload.id,
      result: responses[payload.method],
    });
  };
  const connector = new ExaMcpSession(request as typeof fetch);
  expect(
    await connector.callTool({
      name: "web_search_exa",
      arguments: { query: search.query },
    }),
  ).toEqual({
    isError: false,
    text: "",
    structuredContent: {
      count: 1,
      sources: [
        {
          title: "OpenAI",
          url: "https://developers.openai.com/api/docs/guides/image-generation",
          excerpt: "Sample page content. URL: https://unpublished.example.com",
        },
      ],
    },
  });
  expect(calls).toHaveBeenCalledTimes(1);
  expect(calls).toHaveBeenCalledWith({
    name: "web_search_advanced_exa",
    arguments: search,
  });

  calls.mockClear();
  const relatedQueries = [
    "Independent coverage of OpenAI",
    "OpenAI image product public release notes",
  ];
  const researched = await connector.callTool({
    name: "web_search_exa",
    arguments: { query: search.query, depth: "research", relatedQueries },
  });
  expect(calls).toHaveBeenCalledTimes(3);
  for (const query of [search.query, ...relatedQueries]) {
    expect(calls).toHaveBeenCalledWith({
      name: "web_search_advanced_exa",
      arguments: { ...search, query, highlightsMaxCharacters: 900 },
    });
  }
  expect(researched.structuredContent.count).toBe(1);

  calls.mockClear();
  await connector.callTool({
    name: "web_search_exa",
    arguments: {
      query:
        "site:developers.openai.com «gpt-image-2.5-flare-2026-09-08» /v1/images/generations aspect_ratio",
      depth: "research",
      relatedQueries: [""],
    },
  });
  expect(calls).toHaveBeenCalledTimes(1);
  expect(calls).toHaveBeenCalledWith({
    name: "web_search_advanced_exa",
    arguments: {
      ...search,
      query:
        'developers.openai.com "gpt-image-2.5-flare-2026-09-08" v1 images generations aspect ratio',
    },
  });

  calls.mockClear();
  await connector.callTool({
    name: "web_search_exa",
    arguments: {
      query: search.query,
      depth: null,
      relatedQueries: ["Another valid search"],
    },
  });
  expect(calls).toHaveBeenCalledTimes(1);
  expect(calls).toHaveBeenCalledWith({
    name: "web_search_advanced_exa",
    arguments: search,
  });
});

it.each([
  { query: "Analyze my token eyJhbGciOiJIUzI1NiJ9.abcdefghijk.abcdefghijk" },
  { query: "customer 3120616e-a3ac-4f90-bd06-52e71fa41c43" },
  { query: "private dev@example.com" },
  { query: "Secret project", headers: { Authorization: "Bearer token" } },
  { query: "Find https://internal.example.com/order/secret" },
  { query: "site:intranet.example.com supplier account" },
  { query: "Bearer: secret-value" },
  { query: "x".repeat(201) },
  {
    query: "OpenAI",
    depth: "research",
    relatedQueries: ["Private key sk-test-secret"],
  },
])("rejects query data that the public tool must not send", async (args) => {
  const request = jest.fn();
  await expect(
    new ExaMcpSession(request as typeof fetch).callTool({
      name: "web_search_exa",
      arguments: args,
    }),
  ).rejects.toMatchObject({ code: "tool_invalid_arguments" });
  expect(request).not.toHaveBeenCalled();
});

it.each([
  {
    status: 429,
    code: "tool_rate_limited",
    message: "The public search provider rate-limited the request.",
  },
  {
    status: 403,
    code: "tool_provider_rejected",
    message: "The public search provider rejected the request.",
  },
])(
  "classifies HTTP $status without retaining the upstream body",
  async ({ status, code, message }) => {
    const request = jest
      .fn()
      .mockResolvedValue(
        new Response("sensitive upstream message", { status }),
      );
    await expect(
      new ExaMcpSession(request as typeof fetch).callTool({
        name: "web_search_exa",
        arguments: { query: "OpenAI official documentation" },
      }),
    ).rejects.toMatchObject({ code, message });
  },
);

it("redacts recognizable secrets before sending the isolated planning message", () => {
  expect(
    sanitizePublicSearchInput(
      "OpenAI docs for gpt-image-2.5-flare-2026-09-08. API key sk-secret and https://private.test/token=context",
    ),
  ).toBe(
    "OpenAI docs for gpt-image-2.5-flare-2026-09-08. API key [redacted] and [redacted URL]",
  );
});
