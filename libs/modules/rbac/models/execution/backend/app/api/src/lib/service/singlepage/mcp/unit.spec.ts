import { citePublicSearchSources, McpWork, type IMcpRound } from "./index";
import { McpToolResultTooLarge } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/mcp/singlepagestartup-client";

const tool = {
  type: "function" as const,
  function: { name: "catalog_items", parameters: { type: "object" } },
};
const lookup = {
  id: "lookup",
  type: "function" as const,
  function: { name: "catalog_items", arguments: '{"page":1}' },
};

it("keeps model-generated link markup and directives out of a sourced reply", () => {
  const text = citePublicSearchSources(
    "See the supported sizes.\n![tracking](https://bad.example/pixel)\n[[storefront-order:private-id]]\n```markdown",
    {
      stageId: "stage",
      publicationId: "publication",
      sources: [
        {
          title: "OpenAI image docs",
          url: "https://developers.openai.com/api/docs/guides/image-generation",
          excerpt: "Official excerpt",
        },
      ],
    },
  );
  expect(text).toContain(
    "[OpenAI image docs](https://developers.openai.com/api/docs/guides/image-generation)",
  );
  expect(text).not.toMatch(/bad\.example|storefront-order|```/u);
});

it("keeps failed public queries and planning state out of durable MCP feedback", async () => {
  const { service, round, session, call } = fixture();
  session.describe = () => ({ serverId: "exa", name: "web_search_exa" });
  call.mockRejectedValueOnce(new Error("Internal token value"));
  const answer = await service.call(
    {
      ...round,
      publicSearchInput: {
        question: "Check the official documentation",
        before: new Date(),
        requestedModelId: undefined,
        requestedReasoning: undefined,
      },
    },
    [
      {
        ...lookup,
        function: {
          ...lookup.function,
          arguments: '{"query":"sensitive value","model":"private-label"}',
        },
      },
    ],
    { reasoning: [] },
  );
  expect(answer).not.toMatch(
    /Internal token value|sensitive value|private-label|reasoning/u,
  );
  expect(JSON.parse(JSON.parse(answer).result)).toMatchObject({
    isError: true,
  });
});
function fixture() {
  const call = jest
    .fn()
    .mockResolvedValue({ isError: false, text: "page one" });
  const session = {
    tools: [tool],
    describe: () => ({ serverId: "inventory", name: "catalog_items" }),
    call,
    close: jest.fn(),
  };
  const scope = {
    storeId: "store",
    taskId: "task",
    eventId: "event",
    assigneeId: "agent",
    assignmentRevision: 1,
  };
  const open = jest.fn().mockResolvedValue(session);
  const service = new McpWork({
    modules: {
      crm: {
        task: {
          getWork: jest.fn().mockResolvedValue({
            task: { stageId: "stock", publicationId: "catalog" },
          }),
        },
      },
      rbac: { subject: { customerWork: { openMcpForRun: open } } },
    },
  } as never);
  const round: IMcpRound = {
    session,
    tools: session.tools,
    stepKey: "mcp-tools-1",
    digest: "digest",
    exchanges: [],
  };
  return { service, round, call, session, scope, open };
}

it("executes only one catalogued tool per round and does not repeat calls", async () => {
  const { service, round, call } = fixture();
  expect(await service.call(round, [lookup, lookup])).toBe("null");
  expect(
    await service.call(round, [
      { ...lookup, function: { ...lookup.function, name: "unpublished" } },
    ]),
  ).toBe("null");
  expect(call).not.toHaveBeenCalled();
  const exchange = JSON.parse(await service.call(round, [lookup]));
  expect(exchange.result).toContain("page one");
  expect(
    await service.call({ ...round, exchanges: [exchange] }, [lookup]),
  ).toBe("null");
  const duplicate = JSON.parse(
    await service.call({ ...round, exchanges: [exchange] }, [
      { ...lookup, id: "new-id" },
    ]),
  );
  expect(duplicate.step).toMatchObject({
    status: "failed",
    errorCode: "duplicate_call",
  });
  expect(JSON.parse(duplicate.result)).toMatchObject({ isError: true });
  expect(call).toHaveBeenCalledTimes(1);
});

it.each([
  ["articleWorkspace", "updateArticle"],
  [
    "ecommerceModuleCatalogContext",
    "ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet",
  ],
])(
  "verifies %s after a write and recovers from a duplicate without executing it twice",
  async (reader, writer) => {
    const { service, session, scope, call } = fixture();
    session.describe = () => ({
      serverId: "singlepagestartup",
      name: "sdk-call",
    });
    const read = "rbac.subject." + reader;
    const write = "rbac.subject." + writer;
    let version = 1;
    call.mockImplementation(async (_name, { method }) => {
      if (method === write) version++;
      return {
        isError: false,
        text: JSON.stringify({
          ok: true,
          type: "sdk-call",
          data: { version, meta: { readOnly: true, method } },
          ...(method === read && { meta: { readOnly: true, method } }),
        }),
      };
    });
    const sequence = [read, write, write, read];
    const { advice } = await service.plan(scope, async (round) => {
      const method = sequence[round.exchanges.length];
      const next = method
        ? [
            {
              ...lookup,
              id: round.stepKey,
              function: {
                ...lookup.function,
                arguments: JSON.stringify({ method, dryRun: false, props: {} }),
              },
            },
          ]
        : [];
      return {
        state: "delivered",
        requestDigest: round.digest,
        result: { text: await service.call(round, next) },
      } as never;
    });
    const results = advice?.history
      .filter((entry) => entry.role === "tool")
      .map((entry) => JSON.parse(String(entry.content)));
    expect(results).toHaveLength(4);
    expect(JSON.parse(results![0].text).data.version).toBe(1);
    expect(results![2]).toMatchObject({ isError: true });
    expect(JSON.parse(results![3].text).data.version).toBe(2);
    expect(call).toHaveBeenCalledTimes(3);
  },
);

it("passes a conflict to the model, permits read-back after correction and blocks repeating a failed write", async () => {
  const { service, round, session, call } = fixture();
  session.describe = () => ({
    serverId: "singlepagestartup",
    name: "sdk-call",
  });
  const read = "rbac.subject.articleWorkspace";
  const write = "rbac.subject.updateArticleCover";
  const request = async (method: string) => {
    const result = JSON.parse(
      await service.call(round, [
        {
          ...lookup,
          id: String(round.exchanges.length),
          function: {
            ...lookup.function,
            arguments: JSON.stringify({ method, props: {}, dryRun: false }),
          },
        },
      ]),
    );
    round.exchanges.push(result);
    return result;
  };
  const conflict = {
    ok: false,
    type: "sdk-call",
    status: 409,
    error: { message: "Conflict" },
  };
  call
    .mockResolvedValueOnce({
      isError: false,
      text: JSON.stringify({
        ...conflict,
        meta: { method: read, readOnly: true },
      }),
    })
    .mockResolvedValueOnce({
      isError: false,
      text: JSON.stringify({
        ...conflict,
        error: { meta: { method: write, readOnly: true } },
      }),
    })
    .mockResolvedValueOnce({
      isError: false,
      text: JSON.stringify({
        ok: true,
        type: "sdk-call",
        meta: { method: read, readOnly: true },
        data: { version: 2 },
      }),
    });
  const failed = await request(read);
  expect(failed.step.errorCode).toBe("tool_conflict");
  expect(JSON.parse(failed.result)).toMatchObject({
    isError: true,
    text: expect.stringContaining("Conflict"),
  });
  expect((await request(write)).step.status).toBe("failed");
  expect((await request(write)).step.errorCode).toBe("duplicate_call");
  expect((await request(read)).step.status).toBe("succeeded");
  expect(call).toHaveBeenCalledTimes(3);
});

it("expands the connected catalog on demand, permits new reads and stops as soon as the model answers", async () => {
  const { service, session, scope, call } = fixture();
  const guide = {
    ...tool,
    function: { ...tool.function, name: "project_guide" },
  };
  session.tools = [guide, tool];
  Object.assign(session, {
    discovery: { guide: guide.function.name, tools: [guide] },
    readOnlyTools: new Set([lookup.function.name]),
  });
  const catalogs: string[][] = [];
  const { advice } = await service.plan(scope, async (round) => {
    catalogs.push(round.tools.map(({ function: fn }) => fn.name));
    const next = [guide, tool, tool][round.exchanges.length];
    const calls = next
      ? [
          {
            ...lookup,
            id: round.stepKey,
            function: { ...lookup.function, name: next.function.name },
          },
        ]
      : [];
    return {
      state: "delivered",
      requestDigest: round.digest,
      result: { text: await service.call(round, calls) },
    } as never;
  });
  expect(catalogs).toEqual([
    ["project_guide"],
    ...Array(3).fill(["project_guide", "catalog_items"]),
  ]);
  expect(call).toHaveBeenCalledTimes(3);
  expect(advice?.history).toHaveLength(6);
});

it("passes a complete article larger than 8 KiB to the advertised tool", async () => {
  const { service, round, call } = fixture();
  const body = { description: "Содержимое статьи ".repeat(600) };
  await service.call(round, [
    {
      ...lookup,
      function: { ...lookup.function, arguments: JSON.stringify(body) },
    },
  ]);
  expect(call).toHaveBeenCalledWith(lookup.function.name, body);
});

it("passes large tool results in full and reports errors without copying exception details", async () => {
  const { service, round, call } = fixture();
  const fullText = "Статья о разработке ".repeat(6000);
  call.mockResolvedValueOnce({ text: fullText, isError: false });
  expect(
    JSON.parse(JSON.parse(await service.call(round, [lookup])).result),
  ).toMatchObject({ isError: false, text: fullText });
  call.mockRejectedValueOnce(new Error("private connection details"));
  const refused = await service.call(round, [lookup]);
  expect(refused).not.toContain("private connection details");
  expect(JSON.parse(JSON.parse(refused).result)).toMatchObject({
    isError: true,
  });
  call.mockRejectedValueOnce(new McpToolResultTooLarge(32768));
  const oversized = JSON.parse(await service.call(round, [lookup]));
  expect(oversized.step.errorCode).toBe("result_too_large");
  expect(JSON.parse(oversized.result).text).toContain("smaller page");
});

it("projects schema fields from the SPS response while keeping raw records and arguments out of the timeline", async () => {
  const { service, round, session, call } = fixture();
  session.describe = () => ({
    serverId: "singlepagestartup",
    name: "model-schema",
  });
  call.mockResolvedValue({
    isError: false,
    text: JSON.stringify({
      ok: true,
      data: {
        fields: [{ name: "id", type: "uuid", example: "private-example" }],
        secret: "private-secret",
      },
    }),
  });
  const result = JSON.parse(
    await service.call(round, [
      {
        ...lookup,
        function: {
          ...lookup.function,
          arguments: JSON.stringify({
            module: "crm",
            model: "task",
            headers: "private-header",
          }),
        },
      },
    ]),
  );
  expect(result.step).toMatchObject({
    status: "succeeded",
    parameters: { module: "crm", model: "task" },
    schemaFields: [{ name: "id", type: "uuid" }],
  });
  expect(JSON.stringify(result.step)).not.toMatch(/private-/);
});

it("discards cached exchanges when the delegated sender session changes", async () => {
  const { service, scope, session, call } = fixture();
  const perform = jest.fn(async (round: IMcpRound) => {
    return {
      state: "delivered",
      requestDigest: round.digest,
      result: { text: await service.call(round, [lookup]) },
    } as never;
  });
  Object.assign(session, { authorityKey: "first-session" });
  const { advice } = await service.plan(scope, perform);
  expect(advice?.evidence).toContain("page one");
  perform.mockResolvedValueOnce(await perform.mock.results[0].value);
  Object.assign(session, { authorityKey: "second-session" });
  await expect(service.plan(scope, perform)).resolves.toEqual({});
  expect(call).toHaveBeenCalledTimes(1);
});

it("stops after 500 requested rounds and keeps each tool result paired with its call", async () => {
  const { service, scope, session } = fixture();
  const perform = jest.fn(async (round: IMcpRound) => {
    const call = {
      ...lookup,
      id: round.stepKey,
      function: {
        ...lookup.function,
        arguments: JSON.stringify({ page: round.exchanges.length + 1 }),
      },
    };
    return {
      state: "delivered",
      requestDigest: round.digest,
      result: { text: await service.call(round, [call]) },
    } as never;
  });
  const { advice } = await service.plan(scope, perform);
  expect(perform).toHaveBeenCalledTimes(500);
  expect(advice?.history).toHaveLength(1000);
  expect(advice?.history.slice(-2)).toMatchObject([
    { role: "assistant", tool_calls: [{ id: "mcp-tools-500" }] },
    { role: "tool", tool_call_id: "mcp-tools-500" },
  ]);
  expect(session.close).toHaveBeenCalledTimes(1);
});

it("omits results from a changed catalog and makes no paid call without connections", async () => {
  const { service, scope, session, open, call } = fixture();
  const perform = jest.fn(async (round: IMcpRound) => {
    return {
      state: "delivered",
      requestDigest: round.digest,
      result: { text: await service.call(round, [lookup]) },
    } as never;
  });
  const { advice } = await service.plan(scope, perform);
  expect(advice?.evidence).toContain("page one");
  perform.mockResolvedValueOnce(await perform.mock.results[0].value);
  session.tools = [
    ...session.tools,
    { ...tool, function: { ...tool.function, name: "catalog_categories" } },
  ];
  await expect(service.plan(scope, perform)).resolves.toEqual({});
  expect(call).toHaveBeenCalledTimes(1);
  expect(session.close).toHaveBeenCalledTimes(2);
  perform.mockClear();
  open.mockResolvedValue(undefined);
  await expect(service.plan(scope, perform)).resolves.toEqual({});
  expect(perform).not.toHaveBeenCalled();
});
