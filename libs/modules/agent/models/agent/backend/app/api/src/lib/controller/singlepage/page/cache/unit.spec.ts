/**
 * BDD Suite: agent host page-cache technical routes and string URL handling.
 *
 * Given: the Host page service returns root and nested URL records as strings.
 * When: the Agent page-cache handler processes every configured language.
 * Then: it warms public technical routes and canonical localized paths within the run guards.
 */

const mockLoggerInfo = jest.fn();
const mockLoggerError = jest.fn();

jest.mock("@sps/shared-utils", () => ({
  AGENT_PAGE_CACHE_MAX_CONSECUTIVE_FAILURES: 3,
  AGENT_PAGE_CACHE_SUPERSEDE_CHECK_INTERVAL_IN_MILLISECONDS: 60000,
  HOST_SERVICE_URL: "http://localhost:3000/",
  NEXT_PUBLIC_HOST_SERVICE_URL: "https://example.test/",
  RBAC_SECRET_KEY: "test-rbac-secret",
  READ_ONLY_OPERATION_CONTEXT_KEY: "operation.read-only",
  SEO_SITEMAP_MAX_BYTES: 4096,
}));

jest.mock("@sps/agent/models/agent/sdk/model", () => ({
  runIdHeader: "X-SPS-AGENT-RUN-ID",
}));

jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    languages: [
      {
        title: "English",
        code: "en",
      },
      {
        title: "Russian",
        code: "ru",
      },
    ],
    defaultLanguage: {
      title: "English",
      code: "en",
    },
  },
}));

jest.mock("@sps/backend-utils", () => ({
  requestHostRevalidation: jest.fn(),
  getHttpErrorType: (error: Error) => ({
    details: error,
    message: error.message,
    status: 500,
  }),
  logger: {
    error: (...args: unknown[]) => mockLoggerError(...args),
    info: (...args: unknown[]) => mockLoggerInfo(...args),
  },
}));

import { AGENT_PAGE_CACHE_SUPERSEDE_CHECK_INTERVAL_IN_MILLISECONDS } from "@sps/shared-utils";
import { Handler } from "./index";

const originalFetch = globalThis.fetch;

function createContext(props?: { runId?: string }) {
  return {
    json: jest.fn((payload: unknown) => payload),
    set: jest.fn(),
    req: {
      header: jest.fn(() => props?.runId),
      path: "/api/agent/agents/host-module-page-cache",
    },
  } as any;
}

function createHandler(props?: {
  isRunSuperseded?: jest.Mock;
  urls?: { url: string; languages?: string[] }[];
}) {
  return new Handler({
    agentRun: {
      isRunSuperseded: props?.isRunSuperseded || jest.fn(),
    },
    modules: {
      host: {
        page: {
          urls: jest
            .fn()
            .mockResolvedValue(
              props?.urls ?? [{ url: "/" }, { url: "/gallery/item" }],
            ),
        },
      },
    },
  } as any);
}

const host = "http://localhost:3000";
const publicHost = "https://example.test";
const technicalPaths = [host + "/robots.txt", host + "/sitemap.xml"];
const localizedPaths = [
  host + "/en",
  host + "/ru",
  host + "/en/gallery/item",
  host + "/ru/gallery/item",
];
const urlset =
  '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>';

function xmlResponse(xml: string = urlset) {
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}

function pageResponse(path: string) {
  if (path === host + "/robots.txt") {
    return new Response("User-agent: *\nAllow: /\n", {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (path.startsWith(host + "/sitemap.xml")) {
    return xmlResponse();
  }
  return new Response("<html></html>");
}

describe("Given: Host page URLs use the documented string contract", () => {
  it("warms scheduled visits including noindex shells without expiring fresh pages", async () => {
    const handler = createHandler({
      urls: [{ url: "/" }, { url: "/account", languages: ["ru"] }],
    });
    const invalidate = jest
      .spyOn(handler, "revalidatePage")
      .mockResolvedValue(undefined);
    const visit = jest.fn(async (path: string) => pageResponse(path));
    globalThis.fetch = visit as any;

    await handler.execute(createContext({ runId: "nightly" }), jest.fn());

    expect(visit.mock.calls.map(([url]) => url)).toEqual([
      ...technicalPaths,
      host + "/en",
      host + "/ru",
      host + "/ru/account",
    ]);
    expect(invalidate).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  /**
   * BDD Scenario: root and nested strings expand across languages.
   *
   * Given: root and nested URL strings plus English and Russian languages.
   * When: the page-cache handler completes successfully.
   * Then: every localized path is revalidated before it is fetched with exact separators.
   */
  it("Then: revalidates and fetches canonical default and localized paths", async () => {
    const handler = createHandler();
    const revalidatePage = jest
      .spyOn(handler, "revalidatePage")
      .mockResolvedValue(undefined);
    const fetchPage = jest.fn(async (path: string, _init?: RequestInit) =>
      pageResponse(path),
    );
    globalThis.fetch = fetchPage as any;
    const context = createContext();

    const result = await handler.execute(context, jest.fn());

    expect(context.set).toHaveBeenCalledWith("operation.read-only", true);
    expect(revalidatePage.mock.calls.map(([path]) => path)).toEqual(
      localizedPaths.map((url) => new URL(url).pathname),
    );
    expect(fetchPage.mock.calls).toEqual(
      [...technicalPaths, ...localizedPaths].map((path) => [
        path,
        {
          method: "GET",
          redirect: "error",
          signal: expect.any(AbortSignal),
        },
      ]),
    );
    for (const index of localizedPaths.keys()) {
      expect(revalidatePage.mock.invocationCallOrder[index]).toBeLessThan(
        fetchPage.mock.invocationCallOrder[index + technicalPaths.length],
      );
    }
    expect(context.json).toHaveBeenCalledWith({
      data: {
        ok: true,
      },
    });
    expect(result).toEqual({
      data: {
        ok: true,
      },
    });
  });

  /**
   * BDD Scenario: a page failure does not stop later URLs.
   *
   * Given: the first page fetch fails and later localized pages can succeed.
   * When: the page-cache handler processes the complete URL list.
   * Then: it logs the failed page and still reaches every later revalidation and fetch.
   */
  it("Then: continues after a failed page and completes later URLs", async () => {
    const handler = createHandler();
    const revalidatePage = jest
      .spyOn(handler, "revalidatePage")
      .mockResolvedValue(undefined);
    const fetchPage = jest.fn(async (path: string) =>
      path === host + "/en"
        ? new Response("Unavailable", { status: 503 })
        : pageResponse(path),
    );
    globalThis.fetch = fetchPage as any;
    const context = createContext();

    const result = await handler.execute(context, jest.fn());

    expect(revalidatePage.mock.calls.map(([path]) => path)).toEqual(
      localizedPaths.map((url) => new URL(url).pathname),
    );
    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual([
      ...technicalPaths,
      ...localizedPaths,
    ]);
    expect(mockLoggerError).toHaveBeenCalledWith(
      "http://localhost:3000/en - Failed to fetch page",
      {
        page: "http://localhost:3000/en",
        error: expect.any(Error),
      },
    );
    expect(result).toEqual({
      data: {
        ok: true,
      },
    });
  });

  /**
   * BDD Scenario: a superseded run stops before the URL list ends.
   *
   * Given: a dispatched run whose slug is already owned by a later run.
   * When: the page-cache handler reaches the next URL after the check interval.
   * Then: it stops and reports the reason instead of warming the rest of the site.
   */
  it("Then: stops warming pages once its run was superseded", async () => {
    const isRunSuperseded = jest.fn().mockResolvedValue(true);
    const handler = createHandler({ isRunSuperseded });
    jest.spyOn(handler, "revalidatePage").mockResolvedValue(undefined);
    const fetchPage = jest.fn().mockResolvedValue({
      ok: true,
    });
    globalThis.fetch = fetchPage as any;
    jest
      .spyOn(Date, "now")
      .mockReturnValueOnce(0)
      .mockReturnValue(
        AGENT_PAGE_CACHE_SUPERSEDE_CHECK_INTERVAL_IN_MILLISECONDS,
      );

    const context = createContext({ runId: "run-id" });
    const result = await handler.execute(context, jest.fn());

    expect(isRunSuperseded).toHaveBeenCalledWith({
      slug: "host-module-page-cache",
      runId: "run-id",
    });
    expect(fetchPage).not.toHaveBeenCalled();
    expect(context.json).toHaveBeenCalledWith(
      { data: { ok: false, stopped: "superseded" } },
      409,
    );
    expect(result).toEqual({
      data: {
        ok: false,
        stopped: "superseded",
      },
    });
  });

  /**
   * BDD Scenario: repeated page failures end the run.
   *
   * Given: every page fetch fails and the configured failure bound is three.
   * When: the page-cache handler processes the URL list.
   * Then: it stops after the third consecutive failure and reports the reason.
   */
  it("Then: stops after the configured number of consecutive failures", async () => {
    const handler = createHandler();
    jest.spyOn(handler, "revalidatePage").mockResolvedValue(undefined);
    const fetchPage = jest.fn(
      async (path: string) => new Response("Unavailable", { status: 503 }),
    );
    globalThis.fetch = fetchPage as any;

    const context = createContext();
    const result = await handler.execute(context, jest.fn());

    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual([
      ...technicalPaths,
      host + "/en",
    ]);
    expect(context.json).toHaveBeenCalledWith(
      { data: { ok: false, stopped: "failures" } },
      502,
    );
    expect(result).toEqual({
      data: {
        ok: false,
        stopped: "failures",
      },
    });
  });

  it("Given: no page records, Then: visits and drains both root technical routes", async () => {
    const handler = createHandler({ urls: [] });
    const revalidatePage = jest
      .spyOn(handler, "revalidatePage")
      .mockResolvedValue(undefined);
    const sitemap = xmlResponse(
      `<urlset><url><loc>${publicHost}/sitemap.xml?part=1</loc></url></urlset>`,
    );
    const robots = pageResponse(technicalPaths[0]);
    const fetchPage = jest.fn(async (path: string) =>
      path === technicalPaths[0] ? robots : sitemap,
    );
    globalThis.fetch = fetchPage as any;

    const result = await handler.execute(createContext(), jest.fn());

    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual(technicalPaths);
    expect(robots.bodyUsed).toBe(true);
    expect(sitemap.bodyUsed).toBe(true);
    expect(revalidatePage).not.toHaveBeenCalled();
    expect(result).toEqual({ data: { ok: true } });
  });

  it("Given: a multipart sitemap, Then: warms each bounded local part only once", async () => {
    const handler = createHandler({
      urls: [{ url: "/" }, { url: "/robots.txt" }, { url: "/sitemap.xml" }],
    });
    const revalidatePage = jest
      .spyOn(handler, "revalidatePage")
      .mockResolvedValue(undefined);
    const locations = [
      `${publicHost}/sitemap.xml?part=1`,
      `${publicHost}/sitemap.xml?part=2`,
      `${publicHost}/sitemap.xml?part=100`,
      `${publicHost}/sitemap.xml?part=1`,
      `${publicHost}/sitemap.xml?part=0`,
      `${publicHost}/sitemap.xml?part=01`,
      `${publicHost}/sitemap.xml?part=101`,
      `${publicHost}/sitemap.xml?part=9007199254740993`,
      `${publicHost}/sitemap.xml?part=3#fragment`,
      `${publicHost}/sitemap.xml?part=3&amp;other=1`,
      `${publicHost}/private-key.txt`,
      "https://external.test/sitemap.xml?part=3",
      "https://example.test@external.test/sitemap.xml?part=3",
    ];
    const sitemap = xmlResponse(
      `<?xml version="1.0"?>
      <sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        ${locations.map((loc) => `<sitemap><loc>${loc}</loc></sitemap>`).join("\n")}
      </sitemapindex>`,
    );
    const parts = [xmlResponse(), xmlResponse(), xmlResponse()];
    const fetchPage = jest.fn(async (path: string) => {
      if (path === technicalPaths[1]) {
        return sitemap;
      }
      if (path.includes("?part=")) {
        const part = Number(new URL(path).searchParams.get("part"));
        return parts[[1, 2, 100].indexOf(part)];
      }
      return pageResponse(path);
    });
    globalThis.fetch = fetchPage as any;

    const result = await handler.execute(createContext(), jest.fn());

    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual([
      ...technicalPaths,
      ...[1, 2, 100].map((part) => `${host}/sitemap.xml?part=${part}`),
      ...localizedPaths.slice(0, 2),
    ]);
    expect(parts.every((part) => part.bodyUsed)).toBe(true);
    expect(revalidatePage.mock.calls).toEqual([["/en"], ["/ru"]]);
    expect(result).toEqual({ data: { ok: true } });
  });

  it.each(["<urlset>", "<sitemapindex></sitemapindex>"])(
    "reports a broken sitemap %s even when there are no HTML pages",
    async (xml) => {
      const handler = createHandler({ urls: [] });
      globalThis.fetch = jest.fn(async (path: string) =>
        path === technicalPaths[1] ? xmlResponse(xml) : pageResponse(path),
      ) as any;
      const context = createContext();
      await handler.execute(context, jest.fn());
      expect(context.json).toHaveBeenCalledWith(
        { data: { ok: false, technicalFailed: true } },
        502,
      );
    },
  );

  it("Given: the technical response has a wrong media type or exceeds its size bound, Then: logs both failures and still warms HTML", async () => {
    const handler = createHandler();
    jest.spyOn(handler, "revalidatePage").mockResolvedValue(undefined);
    const robots = new Response("<html>wrong type</html>", {
      headers: { "Content-Type": "text/html" },
    });
    const sitemap = xmlResponse("x".repeat(4097));
    const fetchPage = jest.fn(async (path: string) => {
      if (path === technicalPaths[0]) {
        return robots;
      }
      if (path === technicalPaths[1]) {
        return sitemap;
      }
      return pageResponse(path);
    });
    globalThis.fetch = fetchPage as any;

    const context = createContext();
    const result = await handler.execute(context, jest.fn());

    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual([
      ...technicalPaths,
      ...localizedPaths,
    ]);
    expect(robots.bodyUsed).toBe(true);
    expect(sitemap.bodyUsed).toBe(true);
    expect(mockLoggerError.mock.calls.map(([message]) => message)).toEqual(
      technicalPaths.map((path) => path + " - Failed to fetch page"),
    );
    expect(context.json).toHaveBeenCalledWith(
      { data: { ok: false, technicalFailed: true } },
      502,
    );
    expect(result).toEqual({ data: { ok: false, technicalFailed: true } });
  });

  it("Given: the sitemap returns 503, Then: a successful HTML traversal still reports an incomplete warm-up", async () => {
    const handler = createHandler();
    jest.spyOn(handler, "revalidatePage").mockResolvedValue(undefined);
    const fetchPage = jest.fn(async (path: string) =>
      path === technicalPaths[1]
        ? new Response("Unavailable", { status: 503 })
        : pageResponse(path),
    );
    globalThis.fetch = fetchPage as any;
    const context = createContext();

    await handler.execute(context, jest.fn());

    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual([
      ...technicalPaths,
      ...localizedPaths,
    ]);
    expect(context.json).toHaveBeenCalledWith(
      { data: { ok: false, technicalFailed: true } },
      502,
    );
  });

  it("Given: a run is superseded after robots is fetched, Then: stops before sitemap and localized paths", async () => {
    const isRunSuperseded = jest.fn().mockResolvedValue(true);
    const handler = createHandler({ isRunSuperseded });
    jest.spyOn(handler, "revalidatePage").mockResolvedValue(undefined);
    const now = jest.spyOn(Date, "now").mockReturnValue(0);
    const fetchPage = jest.fn(async (path: string) => {
      now.mockReturnValue(
        AGENT_PAGE_CACHE_SUPERSEDE_CHECK_INTERVAL_IN_MILLISECONDS,
      );
      return pageResponse(path);
    });
    globalThis.fetch = fetchPage as any;
    const context = createContext({ runId: "run-id" });

    await handler.execute(context, jest.fn());

    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual([
      technicalPaths[0],
    ]);
    expect(context.json).toHaveBeenCalledWith(
      { data: { ok: false, stopped: "superseded" } },
      409,
    );
  });

  it("Given: a URL has a verified language list, Then: warms only its published locales", async () => {
    const handler = createHandler({
      urls: [
        { url: "/" },
        { url: "/gallery/item", languages: ["ru"] },
        { url: "/gallery/draft", languages: [] },
      ],
    });
    const revalidatePage = jest
      .spyOn(handler, "revalidatePage")
      .mockResolvedValue(undefined);
    const fetchPage = jest.fn(async (path: string) => pageResponse(path));
    globalThis.fetch = fetchPage as any;

    await handler.execute(createContext(), jest.fn());

    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual([
      ...technicalPaths,
      host + "/en",
      host + "/ru",
      host + "/ru/gallery/item",
    ]);
    expect(revalidatePage.mock.calls).toEqual([
      ["/en"],
      ["/ru"],
      ["/ru/gallery/item"],
    ]);
  });

  it("Given: page enumeration fails, Then: technical routes were still warmed and the next trigger is admitted", async () => {
    const failed = createHandler();
    jest
      .spyOn(failed.service.modules.host.page, "urls")
      .mockRejectedValue(new Error("Page enumeration unavailable"));
    const fetchPage = jest.fn(async (path: string) => pageResponse(path));
    globalThis.fetch = fetchPage as any;

    await expect(failed.execute(createContext(), jest.fn())).rejects.toThrow(
      "Page enumeration unavailable",
    );
    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual(technicalPaths);

    const next = createHandler({ urls: [] });
    const result = await next.execute(createContext(), jest.fn());
    expect(result).toEqual({ data: { ok: true } });
    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual([
      ...technicalPaths,
      ...technicalPaths,
    ]);
  });

  it("Given: a direct warming run is active, Then: rejects an overlapping direct request and permits another after completion", async () => {
    const first = createHandler({ urls: [] });
    const second = createHandler({ urls: [] });
    let resolveRobots!: (response: Response) => void;
    const waitingForRobots = new Promise<Response>((resolve) => {
      resolveRobots = resolve;
    });
    const fetchPage = jest
      .fn(async (path: string) => pageResponse(path))
      .mockImplementationOnce(() => waitingForRobots);
    globalThis.fetch = fetchPage as any;
    const firstRun = first.execute(createContext(), jest.fn());

    const overlappingContext = createContext();
    await second.execute(overlappingContext, jest.fn());
    expect(overlappingContext.json).toHaveBeenCalledWith(
      { data: { ok: false, stopped: "running" } },
      409,
    );

    const scheduled = createContext({ runId: "nightly" });
    await second.execute(scheduled, jest.fn());
    expect(scheduled.json).toHaveBeenCalledWith(
      { data: { ok: false, stopped: "running" } },
      409,
    );
    resolveRobots(pageResponse(technicalPaths[0]));
    await firstRun;
    await second.execute(createContext(), jest.fn());
    expect(fetchPage.mock.calls.map(([path]) => path)).toEqual([
      ...technicalPaths,
      ...technicalPaths,
    ]);
  });
});
