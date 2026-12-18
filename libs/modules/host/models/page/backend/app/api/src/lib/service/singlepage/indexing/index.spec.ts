/**
 * Given deployed Host routes and the public DNS and HTTP responses,
 * when an admin checks the site or submits selected pages,
 * then only live canonical pages reach the IndexNow endpoint.
 */
import type { ISeedResult } from "@sps/shared-backend-api";
import { createContentPolicy } from "@sps/shared-frontend-api/markdown";
import { contentModules } from "@sps/host/backend/app/api/src/lib/content-modules";
import { Service } from "./index";
import { indexingRequestSchema } from "@sps/host/models/page/sdk/model";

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
const fetcher = jest.fn();
const queue = jest.fn();
const policy = () => createContentPolicy(contentModules);
const originalFetch = global.fetch;
const environment = process.env;
const run = (action: Parameters<Service["execute"]>[0]) =>
  new Service({ urls, queue, policy }).execute(action);
const send = (urls = [article]) => run({ action: "submit", urls });
const page = (url: string, variant = "default") => ({
  url,
  variant,
  id: url,
  pageId: "page",
});
let providerStatus: number;
let html: (url: string) => Response;
beforeEach(() => {
  process.env = { ...environment, INDEXNOW_KEY: key, INDEXNOW_ENABLED: "true" };
  queue.mockReset();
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

describe("Production seed followed by a rolling deployment", () => {
  const service = () => new Service({ urls, queue, policy });
  const persisted = (row: object, old?: object) => ({
    new: { variant: "default", ...row },
    old: old && { variant: "default", ...old },
    dump: { id: "local" },
  });
  const mask = { ...page("/news/[blog.articles.slug]"), id: "news" };
  const story = { id: "stored", slug: "first", title: { en: "News" } };
  const seeds = (old?: object): ISeedResult[] => [
    {
      module: "host",
      name: "page",
      type: "model",
      seeds: [
        persisted(mask, mask),
        persisted(page("/admin")),
        persisted(page("/private/[blog.articles.slug]", "noindex")),
        persisted(page("/edit/[social.profiles.id]/[blog.articles.id]")),
        persisted(page("/hidden", "hidden")),
      ],
    },
    {
      module: "blog",
      name: "article",
      type: "model",
      seeds: [
        persisted(story, old),
        persisted({ id: "draft", slug: "draft", variant: "draft" }),
      ],
    },
  ];
  const live = (version: string, value = key) =>
    fetcher.mockResolvedValueOnce(
      new Response(value, { headers: { "x-sps-deployment": version } }),
    );
  const posts = () =>
    fetcher.mock.calls
      .filter(([url]) => url === target)
      .map(([, request]) => JSON.parse(request.body));
  const pending = new Set<string>();
  const changes = new Set<string>();
  const store = {
    addChanges: async (entries: string[]) =>
      entries.forEach((value) => changes.add(value)),
    takeChanges: async () => {
      const current = [...changes];
      changes.clear();
      return current;
    },
    add: async (entries: string[]) =>
      entries.forEach((url) => pending.add(url)),
    pending: async () => !!(changes.size || pending.size),
    take: async () => {
      const batch = [...pending].slice(0, 10);
      batch.forEach((url) => pending.delete(url));
      return batch;
    },
  };
  beforeEach(() => {
    process.env.INDEXNOW_AFTER_SEED = "true";
    process.env.NEXT_DEPLOYMENT_ID = "new";
    changes.clear();
    pending.clear();
    queue.mockReturnValue(store);
    urls.mockResolvedValue([
      { ...page("/news/first"), pageId: mask.id },
      page("/unchanged"),
    ]);
  });

  it.each([
    ["INDEXNOW_ENABLED", "false"],
    ["INDEXNOW_AFTER_SEED", ""],
    ["INDEXNOW_AFTER_SEED", "false"],
    ["NEXT_DEPLOYMENT_ID", ""],
    ["INDEXNOW_KEY", ""],
    ["INDEXNOW_KEY", "bad/key"],
  ])("does no work with %s=%s", async (name, value) => {
    process.env[name] = value;
    await service().afterSeed(seeds());
    await service().submitSeeded();
    expect(queue).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("waits for the right release and key, then notifies only the new article in both locales once", async () => {
    await service().afterSeed(seeds());
    expect(fetcher).not.toHaveBeenCalled();
    for (const [version, value] of [
      ["old", key],
      ["new", "wrong-key"],
    ]) {
      live(version, value);
      expect(await service().submitSeeded()).toBe("waiting");
    }
    expect(urls).not.toHaveBeenCalled();
    live("new");
    await service().submitSeeded();
    await service().afterSeed(
      seeds({ ...story, adminTitle: "Old", updatedAt: "yesterday" }),
    );
    await service().submitSeeded();
    expect(posts()).toEqual([
      {
        host: "site.test",
        key,
        keyLocation: origin + "/" + key + ".txt",
        urlList: [origin + "/en/news/first", origin + "/ru/news/first"],
      },
    ]);
    expect(pending.size).toBe(0);
  });

  it("detects changed linked text after seed remaps IDs and skips a translation that is noindex", async () => {
    const link = {
      id: "stored-link",
      articleId: story.id,
      websiteBuilderModuleWidgetId: "stored-widget",
    };
    const widget = {
      variant: "content-rich",
      id: link.websiteBuilderModuleWidgetId,
      description: { ru: "Обновление" },
    };
    await service().afterSeed([
      ...seeds(story),
      {
        module: "blog",
        type: "relation",
        name: "articles-to-website-builder-module-widgets",
        seeds: [persisted(link, link)],
      },
      {
        module: "website-builder",
        name: "widget",
        type: "model",
        seeds: [persisted(widget, { ...widget, description: {} })],
      },
    ]);
    live("new");
    const render = html;
    html = (url) => {
      const response = render(url);
      if (url.includes("/en/")) response.headers.set("X-Robots-Tag", "noindex");
      return response;
    };
    await service().submitSeeded();
    expect(posts().map((body) => body.urlList)).toEqual([
      [origin + "/ru/news/first"],
    ]);
  });

  it("keeps changes during a route lookup failure and excludes unpublished pages and injected URLs", async () => {
    await service().afterSeed(seeds({ ...story, title: { en: "Old" } }));
    pending.add("https://other.test/ru/news/first");
    live("new");
    urls.mockRejectedValueOnce(new Error("not ready"));
    await expect(service().submitSeeded()).rejects.toThrow("not ready");
    expect(changes.size).toBeGreaterThan(0);
    expect(pending.size).toBe(1);
    live("new");
    urls.mockResolvedValueOnce([]);
    await service().submitSeeded();
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual(
      Array(2).fill(origin + "/" + key + ".txt"),
    );
  });

  function snapshot(
    source: string,
    ...records: Array<Record<string, unknown>>
  ): ISeedResult {
    const [module, kind, name] = source.split("/");
    return {
      module,
      name,
      type: kind === "relations" ? "relation" : "model",
      seeds: records.map(({ previous, ...row }) =>
        persisted(
          row,
          previous === null ? undefined : { ...row, ...(previous as object) },
        ),
      ),
    };
  }

  it.each(["button", "feature", "placement"])(
    "traces a %s change through nested Website Builder placements to every public owner",
    async (edit) => {
      const expected = ["/landing", "/contact"];
      urls.mockResolvedValue(
        [...expected, "/unrelated"].map((url) => ({
          ...page(url),
          pageId: url.slice(1),
        })),
      );
      await service().afterSeed([
        snapshot(
          "host/models/page",
          ...["landing", "contact", "unrelated", "disabled"].map((id) => ({
            id,
            url: "/" + id,
            variant: id === "disabled" ? "noindex" : "default",
          })),
        ),
        snapshot(
          "host/relations/pages-to-widgets",
          ...["landing", "contact", "unrelated", "disabled"].map((pageId) => ({
            id: pageId,
            pageId,
            widgetId: "host",
            variant: pageId === "unrelated" ? "hidden" : "default",
          })),
        ),
        snapshot("host/models/widget", { id: "host" }),
        snapshot("host/relations/widgets-to-external-widgets", {
          id: "external",
          widgetId: "host",
          externalWidgetId: "builder",
          externalModule: "website-builder",
        }),
        snapshot("website-builder/models/widget", {
          id: "builder",
          variant: "content-feature-find-card",
        }),
        snapshot("website-builder/relations/widgets-to-features", {
          id: "feature-placement",
          widgetId: "builder",
          featureId: "card",
          previous: edit === "placement" ? null : {},
        }),
        snapshot("website-builder/models/feature", {
          id: "card",
          variant: "card",
          description: { ru: "Новое" },
          previous: edit === "feature" ? { description: {} } : {},
        }),
        snapshot("website-builder/relations/features-to-buttons-arrays", {
          id: "cta",
          featureId: "card",
          buttonsArrayId: "buttons",
        }),
        snapshot("website-builder/models/buttons-array", { id: "buttons" }),
        snapshot("website-builder/relations/buttons-arrays-to-buttons", {
          id: "action",
          buttonsArrayId: "buttons",
          buttonId: "buy",
        }),
        snapshot("website-builder/models/button", {
          id: "buy",
          title: { ru: "Заказать" },
          previous: edit === "button" ? { title: { ru: "Купить" } } : {},
        }),
      ]);
      live("new");
      await service().submitSeeded();
      expect(posts().map((body) => body.urlList)).toEqual([
        ["en", "ru"].flatMap((language) =>
          ["/contact", "/landing"].map(
            (path) => origin + "/" + language + path,
          ),
        ),
      ]);
    },
  );

  const catalog = () => [
    snapshot(
      "host/models/page",
      { id: "product", url: "/shop/[ecommerce.products.slug]" },
      { id: "service", url: "/services/[ecommerce.products.id]" },
      { id: "category", url: "/departments/[ecommerce.categories.slug]" },
    ),
    snapshot(
      "ecommerce/models/product",
      { id: "sku-1", slug: "one", title: { ru: "Стул" } },
      { id: "sku-2", slug: "two" },
      { id: "sku-3", slug: "hidden", variant: "hidden", previous: null },
    ),
    snapshot(
      "ecommerce/models/category",
      { id: "furniture", slug: "chairs" },
      { id: "another", slug: "books" },
    ),
    snapshot("ecommerce/relations/categories-to-products", {
      id: "link",
      categoryId: "furniture",
      productId: "sku-1",
    }),
  ];

  it.each(["product", "attribute", "offer", "block"])(
    "resolves a changed %s through catalog masks and the linked category without sending unrelated items",
    async (edit) => {
      const inputs = catalog();
      if (edit === "product") inputs[1].seeds[0].old.title = {};
      inputs.push(
        snapshot("ecommerce/models/attribute", {
          id: "price",
          number: "50",
          previous:
            edit === "attribute" || edit === "offer" ? { number: "40" } : {},
        }),
        snapshot("ecommerce/relations/stores-to-products", {
          id: "offer",
          storeId: "store",
          productId: "sku-1",
        }),
        edit === "offer"
          ? snapshot("ecommerce/relations/stores-to-products-to-attributes", {
              id: "price-link",
              storesToProductsId: "offer",
              attributeId: "price",
            })
          : snapshot("ecommerce/relations/products-to-attributes", {
              id: "price-link",
              productId: "sku-1",
              attributeId: "price",
            }),
        snapshot(
          "ecommerce/relations/products-to-website-builder-module-widgets",
          {
            id: "widget-link",
            productId: "sku-1",
            websiteBuilderModuleWidgetId: "block",
          },
        ),
        snapshot("website-builder/models/widget", {
          id: "block",
          description: { en: "Updated" },
          previous: edit === "block" ? { description: {} } : {},
        }),
      );
      const paths = ["/departments/chairs", "/services/sku-1", "/shop/one"];
      urls.mockResolvedValue(
        [...paths, "/shop/two", "/shop/hidden", "/departments/books"].map(
          (path) => ({
            ...page(path),
            pageId: path.startsWith("/shop/")
              ? "product"
              : path.startsWith("/services/")
                ? "service"
                : "category",
          }),
        ),
      );
      await service().afterSeed(inputs);
      live("new");
      await service().submitSeeded();
      expect(posts().map((body) => body.urlList)).toEqual([
        ["en", "ru"].flatMap((language) =>
          paths.map((path) => origin + "/" + language + path),
        ),
      ]);
    },
  );

  it("notifies both categories when the placement moves, without resending the product", async () => {
    const inputs = catalog();
    inputs[3].seeds[0].old.categoryId = "another";
    await service().afterSeed(inputs);
    urls.mockResolvedValue([
      { ...page("/departments/books"), pageId: "category" },
      { ...page("/departments/chairs"), pageId: "category" },
      { ...page("/shop/one"), pageId: "product" },
    ]);
    live("new");
    await service().submitSeeded();
    expect(posts()[0].urlList).toEqual(
      ["en", "ru"].flatMap((language) =>
        ["books", "chairs"].map(
          (slug) => origin + "/" + language + "/departments/" + slug,
        ),
      ),
    );
  });

  it("ignores an unchanged catalog and independent order data even with overlapping IDs", async () => {
    await service().afterSeed([
      ...catalog(),
      snapshot("ecommerce/models/order", {
        id: "sku-1",
        title: "New order",
        previous: null,
      }),
    ]);
    expect(pending.size).toBe(0);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uses only the current Page URLs and their owners, including routes with multiple parameters", async () => {
    const mask =
      "/market/[ecommerce.categories.slug]/[ecommerce.products.slug]";
    const input = catalog();
    input[0] = snapshot("host/models/page", { id: "catalog", url: mask });
    input[1].seeds[0].old.title = {};
    await service().afterSeed(input);
    expect(urls).not.toHaveBeenCalled();
    urls.mockResolvedValue([
      { ...page("/market/chairs/one"), pageId: "catalog" },
      { ...page("/market/books/one"), pageId: "different-owner" },
      { ...page("/market/desks/one", "noindex"), pageId: "catalog" },
      { ...page("/market/books/two"), pageId: "catalog" },
    ]);
    live("new");
    await service().submitSeeded();
    expect(urls).toHaveBeenCalledTimes(1);
    expect(posts().map((body) => body.urlList)).toEqual([
      [origin + "/en/market/chairs/one", origin + "/ru/market/chairs/one"],
    ]);
  });

  it("bounds each batch and stops on a rate limit without replaying the POST", async () => {
    const pages = Array.from({ length: 6 }, (_, index) =>
      page("/new-" + index),
    );
    urls.mockResolvedValue(pages.map((row) => ({ ...row, pageId: row.id })));
    await service().afterSeed([
      {
        module: "host",
        name: "page",
        type: "model",
        seeds: pages.map((item) => persisted(item)),
      },
    ]);
    providerStatus = 429;
    live("new");
    expect(await service().submitSeeded()).toBe("failed");
    expect(posts()).toHaveLength(1);
    expect(posts()[0].urlList).toHaveLength(10);
    expect(pending.size).toBe(2);
  });
});
