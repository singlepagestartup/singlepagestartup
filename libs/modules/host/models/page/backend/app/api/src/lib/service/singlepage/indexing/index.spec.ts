/**
 * Given deployed Host routes and the public DNS and HTTP responses,
 * when an admin checks the site or submits selected pages,
 * then only live canonical pages reach the IndexNow endpoint.
 */
import { Service } from "./index";
import { indexingRequestSchema } from "@sps/host/models/page/sdk/model";

jest.mock("@sps/shared-configuration", () => ({
  internationalization: { languages: [{ code: "ru" }, { code: "en" }] },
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
const fetcher = jest.fn();
const originalFetch = global.fetch;
const environment = process.env;
const run = (action: Parameters<Service["execute"]>[0]) =>
  new Service({ urls }).execute(action);
const send = (urls = [article]) => run({ action: "submit", urls });
const page = (url: string, variant = "default") => ({
  url,
  variant,
  pageId: "page",
});
let providerStatus: number;
let html: (url: string) => Response;
beforeEach(() => {
  process.env = { ...environment, INDEXNOW_KEY: key, INDEXNOW_ENABLED: "true" };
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
  global.fetch = fetcher.mockReset().mockImplementation(async (url: string) => {
    if (url === origin + "/" + key + ".txt") return new Response(key);
    if (url === target) return new Response(null, { status: providerStatus });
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
  expect(await run({ action: "check" })).toEqual({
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
  expect(await run({ action: "check" })).toMatchObject({
    dns: { google: "unavailable", bing: "unconfigured", yandex: "incomplete" },
  });
});
it("includes an article that arrived through seed and refuses it after unpublishing", async () => {
  const input = { action: "pages", query: "", offset: 0 } as const;
  urls.mockResolvedValueOnce([]);
  expect(await run(input)).toEqual({ urls: [], total: 0 });
  expect(await run(input)).toEqual({ urls: [alternate, article], total: 2 });
  expect(await run({ ...input, query: "RU/" })).toEqual({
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
      article,
      target,
    ]);
    const request = fetcher.mock.calls[2][1];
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
  expect(await run({ action: "check" })).toMatchObject({ key: "verified" });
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
    expect(fetcher.mock.calls[1][1].redirect).toBe("manual");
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
    expect(indexingRequestSchema.safeParse(data).success).toBe(false);
  }
});
