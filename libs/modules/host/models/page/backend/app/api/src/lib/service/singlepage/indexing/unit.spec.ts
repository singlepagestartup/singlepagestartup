/**
 * Given deployed Host routes and the public DNS and HTTP responses,
 * when an admin checks the site or submits selected pages,
 * then only live canonical pages reach the IndexNow endpoint.
 */
import type {
  IndexingDocument,
  IndexingSummary,
  IIndexingLease,
} from "../../../repository/indexing";
import { Service } from "./index";
import {
  indexingSubmitSchema,
  indexingCheckSchema,
} from "@sps/host/models/page/sdk/model";

jest.mock("@sps/shared-configuration", () => ({
  ...jest.requireActual("@sps/shared-configuration"),
  internationalization: {
    ...jest.requireActual("@sps/shared-configuration").internationalization,
    languages: [{ code: "ru" }, { code: "en" }],
  },
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_HOST_SERVICE_URL: "https://site.test",
}));

const origin = "https://site.test";
const key = "public-key";
const target = "https://api.indexnow.org/indexnow";
const article = origin + "/ru/article";
const alternate = origin + "/en/article";
const urls = jest.fn();
const fetcher = Object.assign(jest.fn(), { preconnect: jest.fn() });
const content = jest.fn();
const seo = jest.fn();
jest.mock("@sps/host/models/page/sdk/server", () => ({
  api: {
    content: (props: unknown) => content(props),
    resolveSeo: (props: unknown) => seo(props),
  },
}));

let documents: Map<string, IndexingDocument>;
let summary: IndexingSummary | null;
let baselined: boolean;
let date: string | undefined;
let leaseId: string | null;
let leaseUntil: number | null;
let retryAt: Date | null;
const repository = {
  state: async () => {
    const pending = Array.from(documents.values()).filter(
      (value) =>
        value.observedHash && value.observedHash !== value.referenceHash,
    );
    return {
      state: {
        origin,
        version: 1,
        baselined,
        summary,
        leaseId,
        scheduledDate: date ?? null,
        leaseUntil: leaseUntil ? new Date(leaseUntil) : null,
        retryAt,
      },
      pending: pending.length,
      paths: pending.map(({ pathname }) => pathname),
    };
  },
  claim: async (_version: number, scheduled?: string) => {
    if (
      (leaseId && (leaseUntil === null || leaseUntil > Date.now())) ||
      (scheduled && scheduled === date)
    ) {
      return undefined;
    }
    leaseId = "lease";
    leaseUntil = Date.now() + 90_000;
    return { id: leaseId, baselined, retryAt };
  },
  documents: async (paths: string[]) =>
    paths.flatMap((pathname) =>
      documents.get(pathname) ? [documents.get(pathname)!] : [],
    ),
  save: async (
    lease: IIndexingLease,
    progress: {
      documents?: IndexingDocument[];
      summary?: IndexingSummary;
      completed?: { scanId: string; scheduledDate?: string };
      retryAt?: Date | null;
    } = {},
  ) => {
    if (lease.id !== leaseId || !leaseUntil || leaseUntil <= Date.now()) {
      throw new Error("lease expired");
    }
    leaseUntil = Date.now() + 90_000;
    if (progress.summary) summary = { ...progress.summary };
    if (progress.retryAt !== undefined) retryAt = progress.retryAt;
    for (const doc of progress.documents ?? [])
      documents.set(doc.pathname, { ...doc });
    if (progress.completed) {
      baselined = true;
      date = progress.completed.scheduledDate ?? date;
      for (const doc of documents.values()) {
        if (doc.scanId !== progress.completed.scanId)
          documents.delete(doc.pathname);
      }
    }
  },
  release: async (lease: IIndexingLease) => {
    if (leaseId === lease.id) {
      leaseId = null;
      leaseUntil = null;
    }
  },
};
const service = () => new Service({ urls, repository: () => repository });
const posts = () =>
  fetcher.mock.calls
    .filter(([url]) => url === target)
    .map(([, request]) => JSON.parse(request.body).urlList);
const originalFetch = global.fetch;
const environment = process.env;
const send = (urls = [article]) => service().submit(urls);
const page = (url: string, variant = "default") => ({
  url,
  variant,
  id: url,
  pageId: "page",
});
let providerStatus: number;
let retryAfterHeader: string | undefined;
let html: (url: string) => Response;
beforeEach(() => {
  process.env = { ...environment, INDEXNOW_KEY: key, INDEXNOW_ENABLED: "true" };
  documents = new Map();
  summary = null;
  baselined = false;
  leaseId = null;
  leaseUntil = null;
  retryAt = null;
  retryAfterHeader = undefined;
  date = undefined;
  delete process.env.NEXT_DEPLOYMENT_ID;
  content.mockReset().mockImplementation(async ({ url }) => ({
    language: url.split("/")[1],
    blocks: [{ type: "paragraph", text: "Public article" }],
  }));
  seo.mockReset().mockImplementation(async ({ url }) => ({
    metadata: {
      robots: { index: true },
      alternates: { canonical: origin + url },
      title: "Article",
      description: "Public article",
    },
  }));
  urls
    .mockReset()
    .mockResolvedValue([
      page("/article"),
      page("/admin"),
      page("/private", "noindex"),
      page("/hidden", "hidden"),
      page("/article"),
    ]);
  html = (url) =>
    new Response(`<link href="${url}" rel="canonical">`, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  providerStatus = 200;
  global.fetch = fetcher;
  fetcher.mockReset().mockImplementation(async (url: string) => {
    if (url === origin + "/" + key + ".txt")
      return new Response(key, {
        headers: process.env.NEXT_DEPLOYMENT_ID
          ? { "x-sps-deployment": process.env.NEXT_DEPLOYMENT_ID }
          : {},
      });
    if (url === target)
      return new Response(null, {
        status: providerStatus,
        headers: retryAfterHeader
          ? { "Retry-After": retryAfterHeader }
          : undefined,
      });
    if (url.startsWith("https://dns.google/")) throw new Error("offline");
    return html(url);
  });
});
afterEach(() => {
  global.fetch = originalFetch;
  process.env = environment;
});

it("finds the current DNS values by record owner and type without contacting IndexNow", async () => {
  Object.assign(process.env, {
    GOOGLE_SEARCH_CONSOLE_TXT_NAME: "site.test",
    GOOGLE_SEARCH_CONSOLE_TXT_VALUE: "google-site-verification=expected",
    YANDEX_WEBMASTER_TXT_NAME: "site.test",
    YANDEX_WEBMASTER_TXT_VALUE: "yandex-verification: expected",
    BING_WEBMASTER_CNAME_NAME: "code.site.test",
    BING_WEBMASTER_CNAME_TARGET: "verify.bing.com",
  });
  const records = [
    {
      name: "site.test.",
      type: 16,
      data: '"google-site-verification=expected"',
    },
    { name: "site.test.", type: 16, data: "yandex-verification: previous" },
    { name: "other.test.", type: 16, data: "yandex-verification: expected" },
    { name: "code.site.test.", type: 5, data: "VERIFY.BING.COM." },
  ];
  fetcher.mockImplementation(async (url: string) =>
    url.startsWith("https://dns.google/")
      ? Response.json({ Status: 0, Answer: records })
      : new Response(key),
  );
  expect(await service().check()).toMatchObject({
    origin,
    key: "verified",
    dns: { google: "found", bing: "found", yandex: "missing" },
  });
  expect(fetcher.mock.calls.some(([url]) => url === target)).toBe(false);
});
it("distinguishes an incomplete configuration from DNS failure", async () => {
  Object.assign(process.env, {
    GOOGLE_SEARCH_CONSOLE_TXT_NAME: "site.test",
    GOOGLE_SEARCH_CONSOLE_TXT_VALUE: "test",
    YANDEX_WEBMASTER_TXT_NAME: "site.test",
    YANDEX_WEBMASTER_TXT_VALUE: "",
    BING_WEBMASTER_CNAME_NAME: "",
    BING_WEBMASTER_CNAME_TARGET: "",
  });
  expect(await service().check()).toMatchObject({
    dns: { google: "unavailable", bing: "unconfigured", yandex: "incomplete" },
  });
});
it("includes an article that arrived through seed and refuses it after unpublishing", async () => {
  const input = { query: "", offset: 0 } as const;
  urls.mockResolvedValueOnce([]);
  expect(await service().pages(input)).toEqual({ urls: [], total: 0 });
  expect(await service().pages(input)).toEqual({
    urls: [alternate, article],
    total: 2,
  });
  expect(await service().pages({ ...input, query: "RU/" })).toEqual({
    urls: [article],
    total: 1,
  });
  urls.mockResolvedValueOnce([page("/article", "noindex")]);
  expect(await send()).toMatchObject({
    submitted: [],
    skipped: [{ url: article, reason: "excluded" }],
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it.each([200, 202, 400, 403, 422, 429, 503])(
  "returns HTTP %i once and excludes foreign, duplicate, private and admin URLs",
  async (status) => {
    providerStatus = status;
    const result = await send([
      article,
      article,
      "https://outside.test/",
      origin + "/en/private",
      origin + "/ru/admin",
    ]);
    expect(result).toMatchObject({ status, submitted: [article] });
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      origin + "/" + key + ".txt",
      origin + "/" + key + ".txt",
      article,
      target,
    ]);
    const request = fetcher.mock.calls[3][1];
    expect(request.method).toBe("POST");
    expect(JSON.parse(request.body)).toEqual({
      host: "site.test",
      key,
      keyLocation: origin + "/" + key + ".txt",
      urlList: [article],
    });
  },
);
it.each([
  ["disabled", "false", key],
  ["disabled", "", key],
  ["invalid", "true", "bad_key!"],
  ["unconfigured", "true", ""],
])(
  "blocks sends for %s before network access",
  async (reason, enabled, value) => {
    process.env.INDEXNOW_ENABLED = enabled;
    process.env.INDEXNOW_KEY = value;
    expect(await send()).toMatchObject({ key: reason, submitted: [] });
    expect(fetcher).not.toHaveBeenCalled();
  },
);
it("checks the live key again before submitting", async () => {
  expect(await service().check()).toMatchObject({ key: "verified" });
  fetcher.mockResolvedValueOnce(new Response("old-key"));
  expect(await send()).toMatchObject({ key: "invalid", submitted: [] });
  expect(urls).not.toHaveBeenCalled();
});
it.each([
  ["redirect", "unavailable"],
  ["error", "unavailable"],
  ["header", "noindex"],
  ["robots", "noindex"],
  ["canonical", "canonical"],
  ["offline", "unavailable"],
])(
  "skips a page with %s and submits its healthy translation",
  async (problem, reason) => {
    const valid = html;
    html = (url) => {
      if (url !== article) return valid(url);
      if (problem === "redirect")
        return Response.redirect("https://outside.test/");
      if (problem === "error") return new Response(null, { status: 503 });
      if (problem === "offline") throw new Error("timeout");
      if (problem === "canonical") return valid(alternate);
      if (problem === "header") {
        const r = valid(url);
        r.headers.set("X-Robots-Tag", "noindex");
        return r;
      }
      return new Response(
        `<link href="${url}" rel="canonical"><meta content='follow, NOINDEX' name='robots'>`,
        { headers: { "Content-Type": "text/html" } },
      );
    };
    expect(await send([article, alternate])).toEqual({
      key: "verified",
      status: 200,
      submitted: [alternate],
      skipped: [{ url: article, reason }],
    });
    expect(fetcher.mock.calls[2][1].redirect).toBe("manual");
  },
);
it("does not automatically retry an ambiguous timeout", async () => {
  const original = fetcher.getMockImplementation()!;
  fetcher.mockImplementation((url: string) =>
    url === target ? Promise.reject(new Error("timeout")) : original(url),
  );
  expect(await send()).toMatchObject({ status: 0, submitted: [article] });
  expect(fetcher.mock.calls.filter(([url]) => url === target)).toHaveLength(1);
});
it("rejects arbitrary options and empty or oversized batches", () => {
  for (const data of [
    { action: "submit", urls: [] },
    { action: "submit", urls: Array(11).fill(article) },
    { action: "check", host: "https://foreign.test" },
    { action: "submit", urls: [article], key: "wrong-key" },
  ]) {
    const { action, ...input } = data;
    const schema =
      action === "check" ? indexingCheckSchema : indexingSubmitSchema;
    expect(schema.safeParse(input).success).toBe(false);
  }
});

describe("Nightly public page changes", () => {
  const day = (date: string) => jest.setSystemTime(new Date(date));
  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: [
        "setTimeout",
        "clearTimeout",
        "setImmediate",
        "clearImmediate",
        "nextTick",
      ],
    });
    day("2026-12-19T01:00:00Z");
    process.env.NEXT_DEPLOYMENT_ID = "release";
  });
  afterEach(() => jest.useRealTimers());

  it("baselines once after 04 Moscow, then submits only changed and new public localized pages", async () => {
    day("2026-12-19T00:59:00Z");
    expect((await service().scan({ scheduled: true })).status).toBe("idle");
    expect(content).not.toHaveBeenCalled();
    day("2026-12-19T01:00:00Z");
    expect(await service().scan({ scheduled: true })).toMatchObject({
      status: "complete",
      read: 2,
      baseline: true,
      submitted: 0,
    });
    expect(posts()).toEqual([]);
    await service().scan({ scheduled: true });
    expect(content).toHaveBeenCalledTimes(2);
    day("2026-12-20T01:00:00Z");
    const defaultContent = content.getMockImplementation()!;
    content.mockImplementation(async (props) => {
      const current = await defaultContent(props);
      return {
        ...current,
        blocks: [
          {
            type: "paragraph",
            text: props.url === "/ru/article" ? "Changed" : "Public article",
          },
        ],
      };
    });
    urls.mockResolvedValue([page("/article"), page("/new")]);
    providerStatus = 202;
    expect(await service().scan({ scheduled: true })).toMatchObject({
      submitted: 3,
      changed: 1,
      created: 2,
      pending: 0,
    });
    expect(posts()).toEqual([
      [origin + "/en/new", article, origin + "/ru/new"],
    ]);
    day("2026-12-21T01:00:00Z");
    expect(await service().scan({ scheduled: true })).toMatchObject({
      submitted: 0,
      pending: 0,
    });
    expect(posts()).toHaveLength(1);
  });

  it("treats ordered blocks and localized SEO as content, but ignores chrome and object key order", async () => {
    await service().scan();
    const existing = content.getMockImplementation()!;
    content.mockImplementation(async (props) => ({
      ...(await existing(props)),
      blocks: [{ text: "Public article", type: "paragraph" }],
      chrome: [{ type: "paragraph", text: "Changed footer" }],
    }));
    expect(await service().scan()).toMatchObject({ changed: 0, pending: 0 });
    const existingSeo = seo.getMockImplementation()!;
    seo.mockImplementation(async (props) => ({
      metadata: {
        ...(await existingSeo(props)).metadata,
        title: props.url === "/ru/article" ? "Updated title" : "Article",
      },
    }));
    expect(await service().scan()).toMatchObject({
      changed: 1,
      pending: 1,
      pendingUrls: [article],
      submitted: 0,
    });
    expect(posts()).toEqual([]);
    expect(await send()).toMatchObject({ status: 200, submitted: [article] });
    expect(await service().scan({ scheduled: true })).toMatchObject({
      pending: 0,
      submitted: 0,
    });
    expect(posts()).toEqual([[article]]);
  });

  it("detects changes to the effective social descriptions and cover", async () => {
    let image = "https://site.test/original.webp";
    let twitterDescription = "Original";
    const existingSeo = seo.getMockImplementation()!;
    seo.mockImplementation(async (props) => ({
      metadata: {
        ...(await existingSeo(props)).metadata,
        ...(props.url === "/ru/article" && {
          openGraph: { images: [{ url: image }] },
          twitter: { description: twitterDescription },
        }),
      },
    }));
    await service().scan();
    expect(posts()).toEqual([]);
    image = "https://site.test/new-cover.webp";
    expect(await service().scan()).toMatchObject({
      changed: 1,
      pendingUrls: [article],
    });
    await send();
    twitterDescription = "Revised social description";
    expect(await service().scan()).toMatchObject({
      changed: 1,
      pendingUrls: [article],
    });
  });

  it.each([
    undefined,
    {
      partial: true,
      language: "ru",
      blocks: [{ type: "paragraph", text: "Incomplete" }],
    },
    { language: "ru", blocks: [] },
    { language: "en", blocks: [{ type: "paragraph", text: "Wrong language" }] },
  ])(
    "retains the previous fingerprint when guest content is incomplete",
    async (incomplete) => {
      await service().scan();
      const previous = documents.get("/ru/article")!.observedHash;
      const existing = content.getMockImplementation()!;
      content.mockImplementation(async (props) =>
        props.url === "/ru/article" ? incomplete : existing(props),
      );
      expect(await service().scan({ scheduled: true })).toMatchObject({
        skipped: 1,
        submitted: 0,
        pending: 0,
      });
      expect(documents.get("/ru/article")?.observedHash).toBe(previous);
      expect(await send()).toMatchObject({
        submitted: [],
        skipped: [{ url: article, reason: "unavailable" }],
      });
      expect(posts()).toEqual([]);
    },
  );

  it("uses the actual public SEO fallback when optional template values are unavailable", async () => {
    await service().scan();
    const existing = seo.getMockImplementation()!;
    seo.mockImplementation(async (props) => ({
      metadata: {
        ...(await existing(props)).metadata,
        title: "Fallback title",
      },
      diagnostics: ["Optional template value is unavailable"],
    }));
    expect(await service().scan({ scheduled: true })).toMatchObject({
      read: 2,
      changed: 2,
      submitted: 2,
    });
    expect(posts()).toHaveLength(1);
  });

  it("does not submit initially unreadable URLs simply because they become readable", async () => {
    const existing = content.getMockImplementation()!;
    content.mockImplementation(async (props) =>
      props.url === "/ru/article" ? undefined : existing(props),
    );
    expect(await service().scan()).toMatchObject({
      read: 1,
      skipped: 1,
      baseline: true,
    });
    content.mockImplementation(existing);
    expect(await service().scan({ scheduled: true })).toMatchObject({
      read: 2,
      created: 0,
      pending: 0,
      submitted: 0,
    });
    expect(posts()).toEqual([]);
  });

  it("retains pending fingerprints after HTTP 429 and sends them the next night", async () => {
    await service().scan();
    const existing = content.getMockImplementation()!;
    content.mockImplementation(async (props) => ({
      ...(await existing(props)),
      blocks: [{ type: "paragraph", text: "Updated" }],
    }));
    providerStatus = 429;
    expect(await service().scan({ scheduled: true })).toMatchObject({
      changed: 2,
      pending: 2,
      submitted: 0,
      error: "indexnow-429",
    });
    expect(posts()).toHaveLength(1);
    day("2026-12-20T01:00:00Z");
    providerStatus = 200;
    expect(await service().scan({ scheduled: true })).toMatchObject({
      pending: 0,
      submitted: 2,
    });
    expect(posts()).toHaveLength(2);
  });

  it.each([true, false])(
    "renews the lease during long enumeration (scheduled=%s)",
    async (scheduled) => {
      let finish!: (pages: ReturnType<typeof page>[]) => void;
      urls.mockImplementationOnce(
        () =>
          new Promise<ReturnType<typeof page>[]>((resolve) => {
            finish = resolve;
          }),
      );
      const save = jest.spyOn(repository, "save");
      try {
        const work = scheduled ? service().scan({ scheduled: true }) : send();
        await jest.advanceTimersByTimeAsync(100_000);
        expect(leaseUntil).toBeGreaterThan(Date.now());
        expect(await repository.claim(1)).toBeUndefined();
        finish([page("/article")]);
        if (scheduled) {
          expect(await work).toMatchObject({ status: "complete", read: 2 });
        } else {
          expect(await work).toMatchObject({
            status: 200,
            submitted: [article],
          });
        }
        expect(leaseId).toBeNull();
        const completedCalls = save.mock.calls.length;
        await jest.advanceTimersByTimeAsync(120_000);
        expect(save).toHaveBeenCalledTimes(completedCalls);
      } finally {
        save.mockRestore();
      }
    },
  );

  it("stops a manual send when an enumeration heartbeat loses its lease", async () => {
    let finish!: (pages: ReturnType<typeof page>[]) => void;
    urls.mockImplementationOnce(
      () =>
        new Promise<ReturnType<typeof page>[]>((resolve) => {
          finish = resolve;
        }),
    );
    const work = send();
    await jest.advanceTimersByTimeAsync(1);
    leaseId = "other-process";
    leaseUntil = Date.now() + 90_000;
    await jest.advanceTimersByTimeAsync(30_000);
    finish([page("/article")]);
    await expect(work).rejects.toThrow("lease renewal failed");
    expect(leaseId).toBe("other-process");
    expect(posts()).toEqual([]);
    expect(content).not.toHaveBeenCalled();
  });

  it("honors a 429 Retry-After lasting longer than a day", async () => {
    await service().scan();
    content.mockImplementation(async ({ url }) => ({
      language: url.split("/")[1],
      blocks: [{ type: "paragraph", text: "Updated" }],
    }));
    providerStatus = 429;
    retryAfterHeader = "172800";
    expect(await service().scan({ scheduled: true })).toMatchObject({
      pending: 2,
      error: "indexnow-429",
    });
    expect(retryAt?.toISOString()).toBe("2026-12-21T01:00:00.000Z");
    day("2026-12-20T01:00:00Z");
    providerStatus = 200;
    expect(await service().scan({ scheduled: true })).toMatchObject({
      submitted: 0,
      pending: 2,
      error: "indexnow-retry-after",
    });
    expect(posts()).toHaveLength(1);
    day("2026-12-21T01:00:00Z");
    expect(await service().scan({ scheduled: true })).toMatchObject({
      pending: 0,
      submitted: 2,
    });
    expect(posts()).toHaveLength(2);
  });

  it("refuses manual sends and holds the scheduled batch for a persisted provider cooldown", async () => {
    await service().scan();
    content.mockImplementation(async ({ url }) => ({
      language: url.split("/")[1],
      blocks: [{ type: "paragraph", text: "Updated" }],
    }));
    providerStatus = 429;
    retryAfterHeader = "172800";
    const deadline = "2026-12-21T01:00:00.000Z";
    expect(await send()).toMatchObject({
      status: 429,
      retryAt: deadline,
      submitted: [article],
    });
    expect(posts()).toHaveLength(1);
    const blocked = await send();
    expect(blocked).toMatchObject({
      retryAt: deadline,
      submitted: [],
      skipped: [],
    });
    expect(blocked).not.toHaveProperty("status");
    expect(posts()).toHaveLength(1);
    expect(await service().check()).toMatchObject({
      scan: { retryAt: deadline, pending: 1 },
    });
    day("2026-12-20T01:00:00Z");
    providerStatus = 200;
    expect(await service().scan({ scheduled: true })).toMatchObject({
      pending: 2,
      retryAt: deadline,
      submitted: 0,
    });
    expect(posts()).toHaveLength(1);
    day("2026-12-21T01:00:00Z");
    expect(await send()).toMatchObject({ status: 200, submitted: [article] });
    expect(posts()).toHaveLength(2);
    expect(await service().scan({ scheduled: true })).toMatchObject({
      pending: 0,
      submitted: 1,
    });
    expect(posts()).toEqual([[article], [article], [alternate]]);
  });

  it("keeps pending changes across manual discovery and blocks a simultaneous submission", async () => {
    await service().scan();
    content.mockImplementation(async ({ url }) => ({
      language: url.split("/")[1],
      blocks: [{ type: "paragraph", text: "Changed" }],
    }));
    expect(await service().scan()).toMatchObject({ changed: 2, pending: 2 });
    leaseId = "other-process";
    expect(await send()).toMatchObject({ busy: true, submitted: [] });
    expect(posts()).toEqual([]);
    leaseId = null;
    expect(await service().scan({ scheduled: true })).toMatchObject({
      pending: 0,
      submitted: 2,
    });
  });
});
