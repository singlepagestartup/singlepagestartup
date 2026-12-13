import { createSiteSearchTool } from "./site-search";

const origin = "https://project.example";
function createTool() {
  return createSiteSearchTool(origin, new AbortController().signal);
}

afterEach(() => jest.restoreAllMocks());

it("reads Markdown from the current origin without credentials or redirects", async () => {
  const markdown = "# Search results\n\n[Статья](/ru/article)";
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(markdown, {
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    }),
  );
  const tool = createTool();
  expect(tool.name).toBe("search_site");
  expect(tool.annotations).toEqual({
    readOnlyHint: true,
    untrustedContentHint: true,
  });
  expect(tool.outputSchema.type).toBe("object");
  expect(await tool.execute({ query: "  café & вопросы?  " })).toEqual({
    status: "ok",
    markdown,
    truncated: false,
  });
  const [url, options] = fetch.mock.calls[0];
  expect(String(url)).toBe(
    `${origin}/.well-known/search?q=caf%C3%A9+%26+%D0%B2%D0%BE%D0%BF%D1%80%D0%BE%D1%81%D1%8B%3F`,
  );
  expect(options).toMatchObject({
    method: "GET",
    credentials: "omit",
    mode: "same-origin",
    redirect: "error",
    referrerPolicy: "no-referrer",
    headers: { Accept: "text/markdown" },
  });
});

it.each([null, "   ", "?!", "a".repeat(161)])(
  "rejects query %s before fetching",
  async (query) => {
    const fetch = jest.spyOn(globalThis, "fetch");
    expect(await createTool().execute({ query })).toMatchObject({
      status: "invalid-query",
    });
    expect(fetch).not.toHaveBeenCalled();
  },
);

it("returns Retry-After guidance without retrying or disclosing the response body", async () => {
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response("error body", {
      status: 503,
      headers: { "Retry-After": "60" },
    }),
  );
  const result = await createTool().execute({ query: "article" });
  expect(result).toMatchObject({
    status: "unavailable",
    retryAfterSeconds: 60,
  });
  expect(JSON.stringify(result)).not.toContain("error body");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("handles an HTML response and a network failure", async () => {
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response("<h1>Page</h1>", {
        headers: { "Content-Type": "text/html" },
      }),
    )
    .mockRejectedValueOnce(new Error("network error"));
  const tool = createTool();
  for (let attempt = 0; attempt < 2; attempt++) {
    expect(await tool.execute({ query: "article" })).toMatchObject({
      status: "unavailable",
    });
  }
});

it("bounds the decoded stream without returning a partial UTF-8 character", async () => {
  const prefix = "a".repeat(32 * 1024 - 1);
  jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(`${prefix}☃`, {
      headers: { "Content-Type": "text/markdown" },
    }),
  );
  expect(await createTool().execute({ query: "article" })).toEqual({
    status: "ok",
    markdown: prefix,
    truncated: true,
  });
});

it("forwards browser cancellation to the request", async () => {
  const caller = new AbortController();
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (_url, options) => {
      caller.abort();
      options?.signal?.throwIfAborted();
      throw new Error("request should have been aborted");
    });
  expect(
    await createTool().execute({ query: "article" }, { signal: caller.signal }),
  ).toMatchObject({ status: "unavailable" });
  expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
});
