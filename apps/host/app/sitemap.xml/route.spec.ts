/**
 * BDD Suite: public sitemap HTTP contract.
 * Given: localized public URLs or a failed upstream page enumeration.
 * When: a crawler requests sitemap.xml.
 * Then: it receives escaped canonical URLs or a non-cacheable 503 on failure.
 */
import { GET } from "./route";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";

jest.mock("@sps/host/models/page/sdk/server", () => ({
  api: { urls: jest.fn() },
}));
jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    languages: [{ code: "en" }, { code: "ru" }],
    defaultLanguage: { code: "en" },
  },
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_HOST_SERVICE_URL: "https://example.test/",
}));

const urls = hostModulePageApi.urls as jest.Mock;

beforeEach(() => {
  urls.mockReset();
});

it("expands each shared Page to configured languages once and escapes XML characters in paths", async () => {
  urls.mockResolvedValue([
    { url: [], language: "ru" },
    { url: ["blog", "one&two"], language: "ru" },
    { url: ["blog", "one&two"], language: "ru" },
    { url: ["about"], language: "en" },
    { url: ["admin"], language: "en" },
    { url: ["about"], language: "xx" },
  ]);
  const response = await GET(new Request("https://example.test/sitemap.xml"));
  const body = await response.text();
  expect(response.status).toBe(200);
  expect(body).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
  expect(body).toContain("<loc>https://example.test/ru</loc>");
  expect(body).toContain("<loc>https://example.test/ru/blog/one&amp;two</loc>");
  expect(body).toContain("<loc>https://example.test/en/about</loc>");
  expect(body.match(/<loc>/g)).toHaveLength(8);
  expect(body).not.toMatch(/hreflang|lastmod/);
});

it("returns a successful empty sitemap only for a successful empty enumeration", async () => {
  urls.mockResolvedValue([]);
  const response = await GET(new Request("https://example.test/sitemap.xml"));
  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain("<loc>");
});

it("publishes only the locales allowed by each Page's content policy", async () => {
  urls.mockResolvedValue([
    { url: ["one"], variant: "default", languages: ["en"] },
    { url: ["two"], variant: "default", languages: [] },
    { url: ["three"], variant: "default" },
    { url: ["four"], variant: "noindex", languages: ["en"] },
  ]);
  const response = await GET(new Request("https://example.test/sitemap.xml"));
  const body = await response.text();
  expect(body.match(/<loc>[^<]+<\/loc>/g)).toEqual([
    "<loc>https://example.test/en/one</loc>",
    "<loc>https://example.test/en/three</loc>",
    "<loc>https://example.test/ru/three</loc>",
  ]);
});

it.each([undefined, new Error("API unavailable")])(
  "does not cache a missing or failed enumeration",
  async (result) => {
    if (result instanceof Error) urls.mockRejectedValue(result);
    else urls.mockResolvedValue(result);
    const response = await GET(new Request("https://example.test/sitemap.xml"));
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("60");
  },
);

it("shares a pending enumeration across the root and a part, then reads fresh pages", async () => {
  urls
    .mockResolvedValueOnce([{ url: ["previous"] }])
    .mockResolvedValueOnce([
      { url: ["previous"], variant: "hidden" },
      { url: ["current"] },
    ]);

  const [root, part] = await Promise.all([
    GET(new Request("https://example.test/sitemap.xml")),
    GET(new Request("https://example.test/sitemap.xml?part=1")),
  ]);
  expect(urls).toHaveBeenCalledTimes(1);
  expect(root.status).toBe(200);
  expect(part.status).toBe(200);
  const previousXml = await root.text();
  expect(previousXml).toContain("/en/previous</loc>");
  expect(await part.text()).toBe(previousXml);

  const next = await GET(new Request("https://example.test/sitemap.xml"));
  const nextXml = await next.text();
  expect(nextXml).toContain("/en/current</loc>");
  expect(nextXml).not.toContain("/en/previous</loc>");
  expect(urls).toHaveBeenCalledTimes(2);
});

it("shares an enumeration failure and retries on the next request", async () => {
  urls
    .mockRejectedValueOnce(new Error("API unavailable"))
    .mockResolvedValueOnce([]);

  const [root, part] = await Promise.all([
    GET(new Request("https://example.test/sitemap.xml")),
    GET(new Request("https://example.test/sitemap.xml?part=1")),
  ]);
  expect(urls).toHaveBeenCalledTimes(1);
  for (const response of [root, part]) {
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("60");
  }

  const next = await GET(new Request("https://example.test/sitemap.xml"));
  expect(next.status).toBe(200);
  expect(urls).toHaveBeenCalledTimes(2);
});

it.each(["", "0", "01", "-1", "1.5", "1e2", "9007199254740992"])(
  "rejects an invalid part number %j before calling the API",
  async (part) => {
    const response = await GET(
      new Request(`https://example.test/sitemap.xml?part=${part}`),
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex");
    expect(urls).not.toHaveBeenCalled();
  },
);

it("splits a large sitemap into discoverable protocol-compliant parts", async () => {
  urls.mockResolvedValue(
    Array.from({ length: 50_001 }, (_, index) => ({
      url: ["article", String(index)],
      language: "ru",
    })),
  );
  const [index, first, second, third, outOfRange] = await Promise.all([
    GET(new Request("https://example.test/sitemap.xml")),
    GET(new Request("https://example.test/sitemap.xml?part=1")),
    GET(new Request("https://example.test/sitemap.xml?part=2")),
    GET(new Request("https://example.test/sitemap.xml?part=3")),
    GET(new Request("https://example.test/sitemap.xml?part=4")),
  ]);
  expect(urls).toHaveBeenCalledTimes(1);
  expect(index.status).toBe(200);
  expect(await index.text()).toContain("sitemap.xml?part=2");
  expect((await first.text()).match(/<url>/g)).toHaveLength(50_000);
  expect((await second.text()).match(/<url>/g)).toHaveLength(50_000);
  expect((await third.text()).match(/<url>/g)).toHaveLength(2);
  expect(outOfRange.status).toBe(404);
});

it("requests indexable routes and filters the legacy full list from an older API", async () => {
  urls.mockResolvedValue([
    { url: ["authors", "public"], variant: "default" },
    { url: ["login"], variant: "noindex" },
    { url: ["hidden"], variant: "hidden" },
    { url: ["draft"], variant: "draft" },
  ]);
  const response = await GET(new Request("https://example.test/sitemap.xml"));
  const body = await response.text();
  expect(urls).toHaveBeenCalledWith({ indexableOnly: true });
  expect(response.status).toBe(200);
  expect(body).toContain("/authors/public</loc>");
  expect(body).not.toMatch(/\/(login|hidden|draft)<\/loc>/);
});
