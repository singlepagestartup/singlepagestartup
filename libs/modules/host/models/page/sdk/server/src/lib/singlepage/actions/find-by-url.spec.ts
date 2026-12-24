/**
 * BDD Suite: Page lookup failure semantics.
 * Given: a Page API response or network failure.
 * When: the server SDK looks up a route with silentNotFound enabled.
 * Then: only HTTP 404 becomes absence; server and transport failures remain errors.
 */
import { api } from "@sps/host/models/page/sdk/server";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  get HOST_SERVICE_REVALIDATION_SECRET() {
    return process.env.HOST_SERVICE_REVALIDATION_SECRET;
  },
}));

describe("guest redirect cache", () => {
  beforeEach(() => {
    jest.replaceProperty(process, "env", {
      ...process.env,
      HOST_SERVICE_REVALIDATION_SECRET: "fixture",
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it("refreshes both absence and destination on query invalidation", async () => {
    const next = { status: 301, destination: "/new" };
    const request = jest.mocked(global.fetch);
    let rule: typeof next | null = null;
    request.mockImplementation(async () =>
      Response.json(
        { data: rule },
        {
          headers: {
            "X-SPS-Public-Cache": "1",
            "X-SPS-Consistency": "registered",
          },
        },
      ),
    );
    for (const value of [null, next, null]) {
      rule = value;
      request.mockClear();
      expect(await api.redirectByUrl("/en/test-cache")).toEqual(
        value ?? undefined,
      );
      expect(await api.redirectByUrl("/en/test-cache")).toEqual(
        value ?? undefined,
      );
      expect(request).toHaveBeenCalledTimes(1);
      const tag = new Headers(request.mock.calls[0][1]?.headers).get(
        "X-SPS-Query-Tag",
      );
      expect(tag).toMatch(/^sps:q:/);
      await api.invalidateRedirects({ tags: [tag!] });
    }
  });

  it("invalidates only the selected path and ignores older in-flight results", async () => {
    const request = jest.mocked(global.fetch);
    const response = () =>
      Response.json(
        { data: null },
        {
          headers: {
            "X-SPS-Public-Cache": "1",
            "X-SPS-Consistency": "registered",
          },
        },
      );
    request.mockImplementation(async () => response());
    await api.redirectByUrl("/ru/kept");
    await api.redirectByUrl("/ru/expired");
    await api.invalidateRedirects({ tags: [], path: "/ru/expired" });
    await api.redirectByUrl("/ru/kept");
    expect(request).toHaveBeenCalledTimes(2);
    request.mockImplementationOnce(async () => {
      await api.invalidateRedirects({ tags: [], path: "/ru/expired" });
      return response();
    });
    await api.redirectByUrl("/ru/expired");
    await api.redirectByUrl("/ru/expired");
    expect(request).toHaveBeenCalledTimes(4);
  });

  it("retries after failures and never publishes unregistered responses", async () => {
    const request = jest.mocked(global.fetch);
    request
      .mockRejectedValueOnce(new Error("offline"))
      .mockImplementation(async () => Response.json({ data: null }));
    await expect(api.redirectByUrl("/ru/error")).rejects.toThrow("offline");
    await api.redirectByUrl("/ru/error");
    await api.redirectByUrl("/ru/error");
    expect(request).toHaveBeenCalledTimes(3);
  });
});

const originalFetch = global.fetch;
const originalPhase = process.env.NEXT_PHASE;

beforeEach(() => {
  global.fetch = jest.fn();
  delete process.env.NEXT_PHASE;
});
afterEach(() => {
  global.fetch = originalFetch;
  if (originalPhase === undefined) delete process.env.NEXT_PHASE;
  else process.env.NEXT_PHASE = originalPhase;
});

it("returns absence only for a real missing page", async () => {
  (global.fetch as jest.Mock).mockResolvedValue(
    new Response(JSON.stringify({ message: "Not found" }), { status: 404 }),
  );
  await expect(
    api.findByUrl({ url: "/missing", silentNotFound: true }),
  ).resolves.toBeUndefined();
});

it.each([undefined, "phase-production-build"])(
  "does not hide a server outage during %s",
  async (phase) => {
    if (phase) process.env.NEXT_PHASE = phase;
    (global.fetch as jest.Mock).mockResolvedValue(
      new Response(JSON.stringify({ message: "Service unavailable" }), {
        status: 503,
      }),
    );
    await expect(
      api.findByUrl({ url: "/article", silentNotFound: true }),
    ).rejects.toMatchObject({ status: 503 });
  },
);

it("propagates transport errors", async () => {
  (global.fetch as jest.Mock).mockRejectedValue(
    new Error("Connection refused"),
  );
  await expect(
    api.findByUrl({ url: "/article", silentNotFound: true }),
  ).rejects.toThrow("Connection refused");
});

it("uses a tracked finite cache only when explicitly requested for a public lookup", async () => {
  (global.fetch as jest.Mock).mockResolvedValue(
    new Response(JSON.stringify({ data: { id: "page-1" } }), { status: 200 }),
  );
  await api.findByUrl({
    url: "/about",
    options: { cache: "force-cache", next: { revalidate: 300 } },
  });
  const [, options] = (global.fetch as jest.Mock).mock.calls[0];
  expect(options.cache).toBe("force-cache");
  expect(options.next.revalidate).toBe(300);
  expect(options.next.tags).toEqual(
    expect.arrayContaining([expect.stringMatching(/^sps:q:[a-f0-9]{64}$/)]),
  );
  expect(options.headers.get("X-SPS-Consistency")).toBe("1");
});

it("does not cache a lookup carrying an authorization header", async () => {
  (global.fetch as jest.Mock).mockResolvedValue(
    new Response(JSON.stringify({ data: { id: "page-1" } }), { status: 200 }),
  );
  await api.findByUrl({
    url: "/account",
    options: {
      cache: "force-cache",
      headers: { Authorization: "Bearer token" },
    },
  });
  const [, options] = (global.fetch as jest.Mock).mock.calls[0];
  expect(options.cache).toBe("no-store");
  expect(options.next.revalidate).toBe(0);
});

it("returns a resolved Page including named route values", async () => {
  (global.fetch as jest.Mock).mockResolvedValue(
    new Response(
      JSON.stringify({
        data: {
          id: "page-1",
          url: "/blog/articles/[blog.articles.slug]",
          routeParams: { "blog.articles.slug": "example" },
        },
      }),
      { status: 200 },
    ),
  );
  await expect(
    api.findByUrl({ url: "/blog/articles/example", silentNotFound: true }),
  ).resolves.toMatchObject({
    id: "page-1",
    routeParams: { "blog.articles.slug": "example" },
  });
});

it("requests a bounded guest redirect lookup without hydrating the Page", async () => {
  const data = { status: 308, destination: "/blog" };
  (global.fetch as jest.Mock).mockResolvedValue(
    new Response(JSON.stringify({ data })),
  );
  await expect(api.redirectByUrl("/en/old")).resolves.toEqual(data);
  const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
  expect(url).toContain("/find-by-url?url=%2Fen%2Fold&redirectOnly=true");
  expect(options).toMatchObject({
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: expect.anything(),
  });
});
