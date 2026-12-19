import QueryString from "qs";
import { factory } from "@sps/shared-frontend-server-api";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import { consistencyContext } from "@sps/shared-backend-api";
import { extractRouteParams } from "@sps/shared-utils";
import {
  defineMarkdownModel,
  type IContentModule,
  type IContentRecord,
  type IContentSdk,
} from "@sps/shared-frontend-api";
import { createContentPolicy } from "@sps/shared-frontend-api/markdown";
import type { IResolvedPage } from "@sps/host/models/page/sdk/model";
import { contentModules } from "@sps/host/backend/app/api/src/lib/content-modules";
import { Service } from "./index";

const id = (value: number) =>
  "10000000-0000-4000-8000-" + String(value).padStart(12, "0");

function row(value: number, fields?: Omit<Partial<IContentRecord>, "id">) {
  return { id: id(value), variant: "default", ...fields } as IContentRecord;
}

function relation(value: number, fields?: Omit<Partial<IContentRecord>, "id">) {
  return row(value, { orderIndex: 0, ...fields });
}

function page(variant = "default", mask = "/") {
  return {
    ...row(1, { variant }),
    url: mask,
    routeParams: {},
  } as unknown as IResolvedPage;
}

function reader(pageData = page()) {
  return new Service({
    async findByUrl({ url, resolveParams }) {
      const routeParams = extractRouteParams({ url, mask: pageData.url });
      return (await resolveParams(routeParams))
        ? { ...pageData, routeParams }
        : undefined;
    },
  });
}

function publishedRows(extra: Record<string, IContentRecord[]> = {}) {
  return {
    "/api/blog/articles-to-file-storage-module-files": [],
    "/api/social/profiles-to-blog-module-articles": [],
    "/api/host/pages-to-layouts": [],
    "/api/host/pages-to-widgets": [
      relation(10, { pageId: id(1), widgetId: id(2), orderIndex: 4 }),
      relation(8, { pageId: id(1), widgetId: id(3), orderIndex: 2 }),
      relation(7, {
        pageId: id(1),
        widgetId: id(2),
        orderIndex: 2,
        variant: "hidden",
      }),
      relation(6, { pageId: id(1), widgetId: id(50), orderIndex: 2 }),
      relation(5, { pageId: id(1), widgetId: id(51), orderIndex: 2 }),
      relation(4, { pageId: id(1), widgetId: id(10), orderIndex: 2 }),
    ],
    "/api/host/widgets": [
      row(3),
      row(2),
      row(50, { variant: "hidden" }),
      row(51),
      row(10),
    ],
    "/api/host/widgets-to-external-widgets": [
      relation(13, {
        widgetId: id(2),
        externalModule: "website-builder",
        externalWidgetId: id(21),
      }),
      relation(12, {
        widgetId: id(3),
        externalModule: "website-builder",
        externalWidgetId: id(22),
      }),
      relation(14, {
        widgetId: id(50),
        externalModule: "website-builder",
        externalWidgetId: id(23),
      }),
      relation(15, {
        widgetId: id(51),
        externalModule: "rbac",
        externalWidgetId: id(23),
      }),
      relation(16, {
        widgetId: id(10),
        externalModule: "website-builder",
        externalWidgetId: id(24),
      }),
    ],
    "/api/website-builder/widgets": [
      row(21, {
        variant: "content-hero",
        title: { en: "Build a project", ru: "Создайте проект" },
        adminTitle: "Internal label",
        metadata: { instruction: "private" },
      }),
      row(22, { variant: "content-steps", title: { en: "Steps", ru: "Шаги" } }),
      row(23, { variant: "content-default", title: { en: "Hidden branch" } }),
      row(24, {
        variant: "content-wallet-accounts",
        title: { en: "Private wallet" },
      }),
    ],
    "/api/rbac/widgets": [row(23, { variant: "admin-v2" })],
    "/api/website-builder/widgets-to-file-storage-module-files": [],
    "/api/website-builder/features-to-file-storage-module-files": [],
    "/api/website-builder/widgets-to-sliders": [],
    "/api/website-builder/widgets-to-features": [
      relation(31, { widgetId: id(22), featureId: id(60), orderIndex: 2 }),
      relation(30, { widgetId: id(22), featureId: id(61), orderIndex: 2 }),
    ],
    "/api/website-builder/widgets-to-buttons-arrays": [],
    "/api/website-builder/features": [
      row(60, { variant: "step", title: { en: "Publish", ru: "Опубликуйте" } }),
      row(61, {
        variant: "step",
        title: { en: "Register", ru: "Зарегистрируйтесь" },
        description: {
          ru: JSON.stringify({
            type: "doc",
            content: [
              {
                type: "heading",
                attrs: { level: 4 },
                content: [{ type: "text", text: "Подготовка" }],
              },
              {
                type: "bulletList",
                content: [
                  {
                    type: "listItem",
                    content: [
                      {
                        type: "paragraph",
                        content: [
                          {
                            type: "text",
                            text: "Руководство",
                            marks: [
                              { type: "link", attrs: { href: "/ru/guides" } },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
              {
                type: "internalData",
                text: "Unknown node",
                content: [{ type: "text", text: "Unknown child" }],
              },
            ],
          }),
        },
      }),
    ],
    "/api/website-builder/features-to-buttons-arrays": [
      relation(33, { featureId: id(61), buttonsArrayId: id(62) }),
    ],
    "/api/website-builder/buttons-arrays": [
      row(62, { variant: "actions-full" }),
    ],
    "/api/website-builder/buttons-arrays-to-buttons": [
      relation(34, { buttonsArrayId: id(62), buttonId: id(63) }),
      relation(35, { buttonsArrayId: id(62), buttonId: id(64) }),
      relation(36, {
        buttonsArrayId: id(62),
        buttonId: id(65),
        variant: "hidden",
      }),
    ],
    "/api/website-builder/buttons": [
      row(63, {
        variant: "action",
        title: { en: "Create an account", ru: "Зарегистрироваться" },
        url: "/registration",
      }),
      row(64, {
        variant: "action",
        title: { en: "Unsafe URL", ru: "Небезопасный URL" },
        url: "javascript:alert(1)",
      }),
      row(65, {
        variant: "action",
        title: { en: "Unpublished link" },
        url: "/hidden",
      }),
    ],
    ...extra,
  };
}

function mockSdk(
  collections: Record<string, IContentRecord[]>,
  denied: Readonly<Record<string, number>> = {},
  quote?: (selection: Record<string, unknown>, id: string) => unknown,
) {
  return jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, options) => {
      const url = new URL(String(input), "http://localhost");
      expect(options).toMatchObject({
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
      });
      const headers = new Headers(options?.headers);
      expect(headers.get("Authorization")).toBeNull();
      expect(headers.get("Cookie")).toBeNull();
      expect(headers.get("X-RBAC-SECRET-KEY")).toBeNull();
      if (denied[url.pathname]) {
        return Response.json(
          { message: "Denied" },
          { status: denied[url.pathname] },
        );
      }
      if (quote && url.pathname.endsWith("/quote")) {
        expect(options?.method).toBe("POST");
        const selection = JSON.parse(String(options?.body));
        return Response.json({
          data: quote(selection, url.pathname.split("/").at(-2)!),
        });
      }
      const rows = collections[url.pathname];
      if (!rows) {
        const parent =
          collections[url.pathname.slice(0, url.pathname.lastIndexOf("/"))];
        const data = parent?.find(
          (record) => record.id === url.pathname.split("/").at(-1),
        );
        if (!data) {
          throw new Error("Unexpected request to " + url.pathname);
        }
        return Response.json({ data });
      }
      const query = QueryString.parse(url.search.slice(1));
      const filters =
        (
          query.filters as
            | {
                and?: {
                  column: string;
                  method: string;
                  value: string | string[] | Record<string, string>;
                }[];
              }
            | undefined
        )?.and ?? [];
      // Leave variant filtering to the reader to exercise its fail-closed checks.
      const matching = rows.filter((entry) =>
        filters.every(({ column, method, value }) => {
          if (column === "variant") return true;
          if (method === "inArray") {
            const values =
              typeof value === "object" ? Object.values(value) : [];
            return values.includes(String(entry[column]));
          }
          return value === String(entry[column]);
        }),
      );
      const start = Number(url.searchParams.get("offset") || 0);
      const limit = Number(url.searchParams.get("limit"));
      return Response.json({ data: matching.slice(start, start + limit) });
    });
}

afterEach(() => {
  jest.restoreAllMocks();
});

it("batches anonymous reads and serializes public nested records in saved order per locale", async () => {
  const request = mockSdk(publishedRows());
  const russian = await reader().resolve("/ru");
  expect(russian).toEqual({
    language: "ru",
    blocks: [
      { type: "heading", level: 2, text: "Шаги" },
      { type: "heading", level: 3, text: "Зарегистрируйтесь" },
      { type: "heading", level: 4, text: "Подготовка" },
      {
        type: "list",
        ordered: false,
        items: [
          [
            { type: "paragraph", text: "Руководство" },
            { type: "link", text: "Руководство", href: "/ru/guides" },
          ],
        ],
      },
      { type: "link", text: "Зарегистрироваться", href: "/ru/registration" },
      { type: "heading", level: 3, text: "Опубликуйте" },
      { type: "heading", level: 1, text: "Создайте проект" },
    ],
  });
  expect(
    request.mock.calls.filter(([url]) => String(url).includes("/features?")),
  ).toHaveLength(1);
  expect(request.mock.calls.some(([url]) => String(url).includes(id(65)))).toBe(
    false,
  );
  expect(
    request.mock.calls.filter(([url]) => String(url).includes("/api/rbac/")),
  ).toHaveLength(1);

  await expect(reader().resolve("/en")).resolves.toMatchObject({
    language: "en",
    blocks: expect.arrayContaining([
      { type: "heading", level: 1, text: "Build a project" },
      { type: "link", text: "Create an account", href: "/en/registration" },
    ]),
  });
});

it("publishes the visible landing follow-up content and follows its saved public buttons", async () => {
  const data = publishedRows({
    "/api/website-builder/widgets-to-features": [
      relation(30, { widgetId: id(22), featureId: id(61), orderIndex: 1 }),
      relation(31, { widgetId: id(22), featureId: id(60), orderIndex: 2 }),
      relation(32, { widgetId: id(22), featureId: id(66), orderIndex: 3 }),
      relation(37, { widgetId: id(22), featureId: id(67), orderIndex: 4 }),
    ],
    "/api/website-builder/features": [
      row(61, {
        variant: "landing-followup",
        title: { en: "Continue the project" },
        description: { en: "Pick up where you left off." },
        subtitle: { en: "Unused by the layout" },
      }),
      row(60, {
        variant: "landing-followup",
        draft: true,
        title: { en: "Draft follow-up" },
      }),
      row(66, { variant: "hidden", title: { en: "Hidden follow-up" } }),
      row(67, {
        variant: "unregistered-variant",
        title: { en: "Unsupported follow-up" },
      }),
    ],
  });
  const request = mockSdk(data);
  const expected = [
    { type: "heading", level: 2, text: "Steps" },
    { type: "heading", level: 2, text: "Continue the project" },
    { type: "paragraph", text: "Pick up where you left off." },
    { type: "link", text: "Create an account", href: "/en/registration" },
    { type: "heading", level: 1, text: "Build a project" },
  ];
  await expect(reader().resolve("/en")).resolves.toEqual({
    language: "en",
    blocks: expected,
  });
  const nestedRequest = request.mock.calls.find(([url]) =>
    String(url).includes("/features-to-buttons-arrays?"),
  );
  expect(String(nestedRequest?.[0])).toContain(id(61));
  for (const hidden of [60, 66, 67]) {
    expect(String(nestedRequest?.[0])).not.toContain(id(hidden));
  }

  request.mockRestore();
  mockSdk(data, { "/api/website-builder/buttons": 403 });
  await expect(reader().resolve("/en")).resolves.toEqual({
    language: "en",
    blocks: expected.filter((block) => block.type !== "link"),
    partial: true,
  });
});

it.each(["hidden", "draft", "noindex"])(
  "does not read the public graph of a %s Page",
  async (variant) => {
    const request = mockSdk(publishedRows());
    await expect(reader(page(variant)).resolve("/ru")).rejects.toThrow(
      "Not Found",
    );
    expect(request).not.toHaveBeenCalled();
  },
);

it("publishes an article and its byline only through their anonymous SDK reads", async () => {
  const data = publishedRows({
    "/api/host/pages-to-widgets": [
      relation(10, { pageId: id(1), widgetId: id(2) }),
    ],
    "/api/host/widgets-to-external-widgets": [
      relation(13, {
        widgetId: id(2),
        externalModule: "blog",
        externalWidgetId: id(70),
      }),
    ],
    "/api/blog/widgets": [row(70, { variant: "article-overview-default" })],
    "/api/blog/articles": [
      row(71, { title: { en: "Public article" }, slug: "article" }),
    ],
    "/api/social/profiles-to-blog-module-articles": [
      relation(79, { blogModuleArticleId: id(71), profileId: id(74) }),
      relation(78, {
        blogModuleArticleId: id(71),
        profileId: id(75),
        variant: "hidden",
      }),
    ],
    "/api/social/profiles/authors": [
      row(74, { title: { en: "Public author" }, avatar: null }),
      row(75, { title: { en: "Hidden byline" }, avatar: null }),
    ],
    "/api/blog/articles-to-website-builder-module-widgets": [
      relation(80, {
        articleId: id(71),
        websiteBuilderModuleWidgetId: id(72),
        variant: "default",
      }),
      relation(81, {
        articleId: id(71),
        websiteBuilderModuleWidgetId: id(73),
        variant: "private",
      }),
    ],
    "/api/website-builder/widgets": [
      row(72, {
        variant: "content-default",
        description: { en: "Article body" },
      }),
      row(73, {
        variant: "content-default",
        description: { en: "Paid subscriber content" },
      }),
    ],
  });
  const request = mockSdk(data);
  const service = reader(page("default", "/articles/[blog.articles.slug]"));
  await expect(service.resolve("/en/articles/article")).resolves.toEqual({
    language: "en",
    blocks: [
      { type: "heading", level: 1, text: "Public article" },
      { type: "link", text: "Public author", href: "/en/authors/" + id(74) },
      { type: "paragraph", text: "Article body" },
    ],
  });
  const paths = request.mock.calls.map(
    ([url]) => new URL(String(url), "http://localhost").pathname,
  );
  expect(paths).toContain("/api/blog/articles/" + id(71));
  expect(paths).toContain("/api/social/profiles/authors/" + id(74));
  expect(paths).not.toContain("/api/social/profiles/" + id(74));
  expect(paths).not.toContain("/api/social/profiles/authors/" + id(75));
  expect(request.mock.calls.some(([url]) => String(url).includes(id(73)))).toBe(
    false,
  );
  request.mockRestore();

  const deniedByline = mockSdk(data, {
    "/api/social/profiles-to-blog-module-articles": 403,
  });
  await expect(service.resolve("/en/articles/article")).resolves.toEqual({
    language: "en",
    blocks: [
      { type: "heading", level: 1, text: "Public article" },
      { type: "paragraph", text: "Article body" },
    ],
    partial: true,
  });
  expect(
    deniedByline.mock.calls.some(([url]) =>
      String(url).includes("/api/social/profiles/authors/"),
    ),
  ).toBe(false);
  deniedByline.mockRestore();

  mockSdk(data, { ["/api/blog/articles/" + id(71)]: 403 });
  await expect(service.resolve("/en/articles/article")).rejects.toThrow(
    "Not Found",
  );
});

it("checks actual guest route body publication without resolving the Page again", async () => {
  const mask = "/articles/[blog.articles.slug]";
  const template = page("default", mask);
  const data = publishedRows({
    "/api/host/pages-to-widgets": [
      relation(10, { pageId: id(1), widgetId: id(2) }),
    ],
    "/api/host/widgets-to-external-widgets": [
      relation(13, {
        widgetId: id(2),
        externalModule: "blog",
        externalWidgetId: id(70),
      }),
    ],
    "/api/blog/widgets": [row(70, { variant: "article-overview-default" })],
    "/api/blog/articles": [
      row(71, { title: { en: "Public article" }, slug: "open" }),
      row(72, {
        title: { en: "Private article" },
        slug: "closed",
        variant: "overview-with-private-content-default",
      }),
      ...Array.from({ length: 70 }, (_, index) =>
        row(100 + index, { slug: "unrelated-" + index }),
      ),
    ],
    "/api/blog/articles-to-website-builder-module-widgets": [],
  });
  let fetch = mockSdk(data);
  const findByUrl = jest.fn();
  const service = new Service({ findByUrl });
  async function published(pathname: string) {
    return service.isPublished({
      page: {
        ...template,
        routeParams: extractRouteParams({ url: pathname, mask }),
      },
      pathname,
      language: "en",
    });
  }
  await expect(published("/articles/open")).resolves.toBe(true);
  await expect(published("/articles/closed")).resolves.toBe(false);
  expect(findByUrl).not.toHaveBeenCalled();
  fetch.mockRestore();

  fetch = mockSdk(data, { "/api/blog/articles": 503 });
  await expect(published("/articles/open")).rejects.toThrow();
  fetch.mockRestore();

  fetch = mockSdk(data, { "/api/blog/articles": 403 });
  await expect(published("/articles/open")).rejects.toThrow(
    "Public page content is incomplete",
  );
  fetch.mockRestore();

  const publicRouteIds = jest.fn(async (_name: string, slug: string) =>
    data["/api/blog/articles"]
      .filter((record) => record.slug === slug)
      .map(({ id }) => id),
  );
  const protectedService = new Service({
    publicRouteIds,
    async findByUrl({ url, resolveParams }) {
      const routeParams = extractRouteParams({ url, mask });
      if (await resolveParams(routeParams)) {
        return { ...template, routeParams };
      }
      return undefined;
    },
  });
  fetch = mockSdk(data, { "/api/blog/articles": 403 });
  await expect(protectedService.resolve("/en/articles/open")).resolves.toEqual({
    language: "en",
    blocks: [{ type: "heading", level: 1, text: "Public article" }],
  });
  expect(publicRouteIds).toHaveBeenCalledWith("blog.articles", "open", 64);
  expect(
    fetch.mock.calls.filter(([url]) =>
      new URL(String(url)).pathname.startsWith("/api/blog/articles/"),
    ),
  ).toHaveLength(1);
  await expect(protectedService.resolve("/en/articles/closed")).rejects.toThrow(
    "Not Found",
  );
  await expect(
    protectedService.resolve("/en/articles/missing"),
  ).rejects.toThrow("Not Found");
  fetch.mockRestore();

  publicRouteIds.mockClear();
  const ambiguous = row(73, {
    slug: "open",
    variant: "overview-with-private-content-default",
  });
  publicRouteIds.mockResolvedValueOnce([id(71), id(73)]);
  fetch = mockSdk(
    {
      ...data,
      "/api/blog/articles": [...data["/api/blog/articles"], ambiguous],
    },
    { "/api/blog/articles": 403 },
  );
  await expect(protectedService.resolve("/en/articles/open")).rejects.toThrow(
    "Not Found",
  );
  fetch.mockRestore();

  publicRouteIds.mockClear();
  fetch = mockSdk(data, { "/api/blog/articles": 403 });
  async function publishedWithKnownId(
    slug: string,
    recordId: string | undefined,
  ) {
    const pathname = "/articles/" + slug;
    return protectedService.isPublished({
      page: {
        ...template,
        routeParams: extractRouteParams({ url: pathname, mask }),
      },
      pathname,
      language: "en",
      resolvedIds: new Map([["blog.articles.slug", recordId]]),
    });
  }
  await expect(publishedWithKnownId("open", id(71))).resolves.toBe(true);
  await expect(publishedWithKnownId("closed", id(72))).resolves.toBe(false);
  await expect(publishedWithKnownId("missing", id(71))).resolves.toBe(false);
  await expect(publishedWithKnownId("open", undefined)).resolves.toBe(false);
  expect(publicRouteIds).not.toHaveBeenCalled();
  expect(
    fetch.mock.calls.some(
      ([url]) => new URL(String(url)).pathname === "/api/blog/articles",
    ),
  ).toBe(false);
  fetch.mockRestore();

  fetch = mockSdk(data, { ["/api/blog/articles/" + id(71)]: 403 });
  await expect(publishedWithKnownId("open", id(71))).resolves.toBe(false);
  fetch.mockRestore();

  mockSdk(data, { ["/api/blog/articles/" + id(71)]: 503 });
  await expect(publishedWithKnownId("open", id(71))).rejects.toThrow();
});

it("fails bounded protected route discovery before reading any excess candidate details", async () => {
  class LimitedService extends Service {
    protected createLimits() {
      return { ...super.createLimits(), reads: 3, exactReads: 2 };
    }
  }
  const publicRouteIds = jest.fn(async () => [id(71), id(72)]);
  const service = new LimitedService({
    findByUrl: jest.fn(),
    publicRouteIds,
  });
  const pathname = "/articles/missing";
  const mask = "/articles/[blog.articles.slug]";
  const request = mockSdk({}, { "/api/blog/articles": 403 });
  await expect(
    service.isPublished({
      page: {
        ...page("default", mask),
        routeParams: extractRouteParams({ url: pathname, mask }),
      },
      pathname,
      language: "en",
    }),
  ).rejects.toThrow("route candidate limit");
  expect(publicRouteIds).toHaveBeenCalledWith("blog.articles", "missing", 1);
  expect(request).toHaveBeenCalledTimes(1);
});

it("ends cyclic branches and enforces the request limits set by the Startup policy", async () => {
  const host = contentModules.host;
  const external = host.relations["widgets-to-external-widgets"];
  const placement = external.variants.default;
  if (!("parent" in placement)) {
    throw new Error("Expected the default external widget placement");
  }
  class StartupService extends Service {
    protected registries = {
      ...contentModules,
      host: {
        ...host,
        relations: {
          ...host.relations,
          "widgets-to-external-widgets": {
            ...external,
            variants: {
              default: {
                ...placement,
                source: "host/models/widget",
                childKey: "widgetId",
              },
            },
          },
        },
      },
    };
  }
  const sdk = mockSdk(publishedRows());
  const pages = { findByUrl: async () => page() };
  await expect(new StartupService(pages).resolve("/en")).rejects.toThrow(
    "Not Found",
  );
  expect(sdk).toHaveBeenCalledTimes(4);

  class ShortDocument extends Service {
    protected createLimits() {
      return { ...super.createLimits(), reads: 2 };
    }
  }
  await expect(new ShortDocument(pages).resolve("/en")).rejects.toThrow(
    "read limit",
  );
});

it("shows a localized sold status on a publicly attached Product", async () => {
  mockSdk(
    publishedRows({
      "/api/host/pages-to-widgets": [
        relation(10, { pageId: id(1), widgetId: id(2) }),
      ],
      "/api/host/widgets-to-external-widgets": [
        relation(13, {
          widgetId: id(2),
          externalModule: "ecommerce",
          externalWidgetId: id(70),
        }),
      ],
      "/api/ecommerce/widgets": [
        row(70, { variant: "product-overview-default" }),
      ],
      "/api/ecommerce/products": [
        row(71, {
          title: { en: "Desk", ru: "Стол" },
          slug: "desk",
          variant: "sold",
          price: 250,
        }),
      ],
      "/api/ecommerce/products-to-website-builder-module-widgets": [],
      "/api/ecommerce/products-to-attributes": [],
      "/api/ecommerce/products-to-file-storage-module-files": [],
      "/api/ecommerce/categories-to-products": [],
      "/api/social/profiles-to-ecommerce-module-products": [],
    }),
  );

  const service = reader(
    page("default", "/products/[ecommerce.products.slug]"),
  );
  await expect(service.resolve("/ru/products/desk")).resolves.toEqual({
    language: "ru",
    blocks: [
      { type: "heading", level: 1, text: "Стол" },
      { type: "paragraph", text: "Продано" },
    ],
  });
});

it.each(["missing", "closed", "denied", "open", "catalog-without-offer"])(
  "never substitutes a product attribute for a Store price (%s)",
  async (state) => {
    const productId = id(71);
    const catalog = state === "catalog-without-offer";
    const data = publishedRows({
      "/api/host/pages-to-widgets": [
        relation(10, { pageId: id(1), widgetId: id(2) }),
      ],
      "/api/host/widgets-to-external-widgets": [
        relation(13, {
          widgetId: id(2),
          externalModule: "ecommerce",
          externalWidgetId: id(70),
        }),
      ],
      "/api/ecommerce/widgets": [
        row(70, {
          variant: catalog
            ? "product-list-default"
            : "product-overview-default",
        }),
      ],
      "/api/ecommerce/widgets-to-products": [
        relation(750, { widgetId: id(70), productId }),
      ],
      "/api/ecommerce/stores": [row(72, { title: { en: "Shop" } })],
      "/api/ecommerce/products": [
        row(71, { title: { en: "Desk" }, slug: "desk", kind: "physical" }),
      ],
      "/api/ecommerce/stores-to-products":
        state === "missing" || catalog
          ? []
          : [
              relation(73, {
                productId,
                storeId: id(72),
                settings: { closedForNewOrders: state === "closed" },
              }),
            ],
      "/api/ecommerce/products-to-file-storage-module-files": [],
      "/api/ecommerce/products-to-website-builder-module-widgets": [],
      "/api/ecommerce/products-to-attributes": [
        relation(200, { productId, attributeId: id(201) }),
        relation(202, { productId, attributeId: id(203) }),
        relation(204, { productId, attributeId: id(205) }),
        relation(206, { productId, attributeId: id(207), variant: "hidden" }),
      ],
      "/api/ecommerce/attributes": [
        row(201, { number: "100.00" }),
        row(203, { number: "92000" }),
        row(205, { formula: "secret_formula" }),
        row(207, { number: "99000" }),
      ],
      "/api/ecommerce/attribute-keys-to-attributes": [
        relation(208, { attributeId: id(201), attributeKeyId: id(211) }),
        relation(209, { attributeId: id(203), attributeKeyId: id(211) }),
        relation(210, { attributeId: id(205), attributeKeyId: id(212) }),
        relation(213, { attributeId: id(207), attributeKeyId: id(211) }),
      ],
      "/api/ecommerce/attribute-keys": [
        row(211, {
          title: { en: "Price" },
          slug: "price",
          type: "price",
          field: "number",
        }),
        row(212, {
          title: { en: "Formula" },
          slug: "price_formula",
          type: "feature",
          field: "formula",
        }),
      ],
      "/api/ecommerce/attributes-to-billing-module-currencies": [
        relation(214, {
          attributeId: id(201),
          billingModuleCurrencyId: id(216),
        }),
        relation(215, {
          attributeId: id(207),
          billingModuleCurrencyId: id(216),
        }),
      ],
      "/api/billing/currencies": [row(216, { slug: "eur", symbol: "€" })],
    });
    mockSdk(
      data,
      {
        "/api/ecommerce/attributes-to-billing-module-currencies": 403,
        ...(state === "denied"
          ? { "/api/ecommerce/stores-to-products": 403 }
          : {}),
      },
      (selection, offerId) => ({
        offerId,
        productId,
        storeId: id(72),
        currencyIds: [id(216)],
        currencyId: selection.currencyId,
        quantity: 1,
        charges: [
          {
            role: "product",
            offerId,
            productId,
            storeId: id(72),
            quantity: 1,
            amount: "250",
          },
        ],
      }),
    );
    const service = catalog
      ? reader()
      : reader(page("default", "/products/[ecommerce.products.slug]"));
    const url = catalog ? "/en" : "/en/products/desk";
    const initial = await service.resolve(url);
    if (state === "open") expect(initial.partial).toBeFalsy();
    expect(initial.blocks).toContainEqual({
      type: "paragraph",
      text: state === "open" ? "Price: 250 EUR" : "Price unavailable",
    });
    expect(JSON.stringify(initial.blocks)).not.toMatch(
      /100 EUR|92000|99000|secret_formula/,
    );
    data["/api/ecommerce/attributes"][0].number = "110.00";
    const updated = await service.resolve(url);
    expect(updated.blocks).toEqual(initial.blocks);
  },
);

it("publishes the anonymous Store quote for a product card and detects price and availability changes", async () => {
  const productId = id(71);
  const storeId = id(72);
  const offerId = id(73);
  const currencyId = id(74);
  const data = publishedRows({
    "/api/host/pages-to-widgets": [
      relation(10, { pageId: id(1), widgetId: id(2) }),
    ],
    "/api/host/widgets-to-external-widgets": [
      relation(13, {
        widgetId: id(2),
        externalModule: "ecommerce",
        externalWidgetId: id(70),
      }),
    ],
    "/api/ecommerce/widgets": [row(70, { variant: "product-list-default" })],
    "/api/ecommerce/widgets-to-products": [
      relation(750, { widgetId: id(70), productId }),
      relation(751, { widgetId: id(70), productId: id(75), variant: "hidden" }),
    ],
    "/api/ecommerce/products": [
      row(71, { title: { en: "Desk" }, slug: "desk", kind: "physical" }),
      row(75, {
        title: { en: "Hidden item" },
        slug: "hidden",
        kind: "physical",
      }),
    ],
    "/api/ecommerce/products-to-file-storage-module-files": [],
    "/api/ecommerce/stores-to-products": [
      relation(73, {
        productId,
        storeId,
        settings: { secretFormula: "private" },
      }),
      relation(76, {
        productId,
        storeId,
        settings: { closedForNewOrders: true },
      }),
    ],
    "/api/ecommerce/stores": [row(72, { title: { en: "Shop" } })],
    "/api/billing/currencies": [row(74, { slug: "usd", symbol: "$" })],
  });
  let amount = "250.00";
  let availableQuantity = 2;
  let quoteVersion = 0;
  const quote = jest.fn((selection, selectedId) => ({
    offerId: selectedId,
    storeId,
    productId,
    currencyId: selection.currencyId,
    currencyIds: [currencyId],
    quantity: selection.quantity,
    availableQuantity,
    charges: selection.currencyId
      ? [
          {
            offerId: selectedId,
            storeId,
            productId,
            role: "product",
            quantity: 1,
            amount,
            formula: "secret_formula",
            inputs: { privateCost: "secret_cost" },
          },
        ]
      : [],
    expiresAt: new Date().toISOString(),
    version: String(++quoteVersion),
  }));
  const request = mockSdk(data, {}, quote);
  const service = reader();
  const first = await service.resolve("/en");
  expect(first.blocks).toContainEqual({
    type: "paragraph",
    text: "Price: 250 USD",
  });
  expect(first.blocks).toContainEqual({ type: "paragraph", text: "In stock" });
  expect(JSON.stringify(first.blocks)).not.toMatch(
    /secret_formula|secret_cost|Hidden item/,
  );
  expect(quote.mock.calls).toEqual([
    [{ quantity: 1, currencyId: "" }, offerId],
    [{ quantity: 1, currencyId }, offerId],
  ]);

  await expect(service.resolve("/en")).resolves.toEqual(first);
  amount = "300.00";
  const changed = await service.resolve("/en");
  expect(changed.blocks).toContainEqual({
    type: "paragraph",
    text: "Price: 300 USD",
  });
  expect(changed.blocks).not.toEqual(first.blocks);

  availableQuantity = 0;
  const unavailable = await service.resolve("/en");
  expect(unavailable.blocks).toContainEqual({
    type: "paragraph",
    text: "Out of stock",
  });
  expect(unavailable.blocks).not.toEqual(changed.blocks);

  request.mockRestore();
  mockSdk(
    data,
    { [`/api/ecommerce/stores-to-products/${offerId}/quote`]: 403 },
    quote,
  );
  const denied = await service.resolve("/en");
  expect(denied.partial).toBe(true);
  expect(JSON.stringify(denied.blocks)).not.toMatch(
    /Price:|secret_formula|secret_cost/,
  );
});

it.each(["catalog", "category"] as const)(
  "publishes every price in a 32-product %s while reusing common guest reads",
  async (kind) => {
    const category = kind === "category";
    const storeId = id(601);
    const secondStoreId = id(602);
    const currencyId = id(603);
    const categoryId = id(604);
    const products = Array.from({ length: 32 }, (_, index) =>
      row(1000 + index, {
        title: { en: `Product ${index}` },
        slug: `product-${index}`,
        kind: "physical",
      }),
    );
    const offers = products.flatMap((product, index) => [
      relation(1100 + index, {
        storeId,
        productId: product.id,
        settings: {},
      }),
      ...(index < 20
        ? [
            relation(1200 + index, {
              storeId: secondStoreId,
              productId: product.id,
              settings: {},
            }),
          ]
        : []),
    ]);
    const data = publishedRows({
      "/api/host/pages-to-widgets": [
        relation(10, { pageId: id(1), widgetId: id(2) }),
      ],
      "/api/host/widgets-to-external-widgets": [
        relation(13, {
          widgetId: id(2),
          externalModule: "ecommerce",
          externalWidgetId: id(70),
        }),
      ],
      "/api/ecommerce/widgets": [
        row(70, {
          variant: category
            ? "category-overview-default"
            : "product-list-default",
        }),
      ],
      "/api/ecommerce/widgets-to-products": products.map((product, index) =>
        relation(1300 + index, {
          widgetId: id(70),
          productId: product.id,
          orderIndex: index,
        }),
      ),
      "/api/ecommerce/categories": [
        row(604, { title: { en: "Category" }, slug: "category" }),
      ],
      "/api/ecommerce/categories-to-products": products.map((product, index) =>
        relation(1400 + index, {
          categoryId,
          productId: product.id,
          orderIndex: index,
        }),
      ),
      "/api/ecommerce/categories-to-website-builder-module-widgets": [],
      "/api/ecommerce/categories-to-file-storage-module-files": [],
      "/api/ecommerce/products": products,
      "/api/ecommerce/products-to-file-storage-module-files": [],
      "/api/ecommerce/stores-to-products": offers,
      "/api/ecommerce/stores": [
        row(601, { title: { en: "Shop A" } }),
        row(602, { title: { en: "Shop B" } }),
      ],
      "/api/billing/currencies": [row(603, { slug: "usd", symbol: "$" })],
    });
    let revisedPrice = "10";
    const quote = jest.fn((selection, offerId) => {
      const offer = offers.find((row) => row.id === offerId);
      if (!offer) throw new Error("Quote requested for an unrelated SKU");
      return {
        offerId,
        storeId: offer.storeId,
        productId: offer.productId,
        currencyId: selection.currencyId,
        currencyIds: [currencyId],
        quantity: 1,
        availableQuantity: null,
        charges: selection.currencyId
          ? [
              {
                offerId,
                storeId: offer.storeId,
                productId: offer.productId,
                role: "product",
                quantity: 1,
                amount: offerId === id(1100) ? revisedPrice : "25",
              },
            ]
          : [],
      };
    });
    const request = mockSdk(data, {}, quote);
    const service = reader(
      page(
        "default",
        category ? "/categories/[ecommerce.categories.slug]" : "/",
      ),
    );
    const url = category ? "/en/categories/category" : "/en";
    const initial = await service.resolve(url);
    const count = category ? offers.length : products.length;
    expect(initial.partial).toBeUndefined();
    expect(
      initial.blocks.filter(
        (block) =>
          block.type === "paragraph" && block.text.startsWith("Price:"),
      ),
    ).toHaveLength(count);
    expect(quote).toHaveBeenCalledTimes(count * 2);
    const reads = (path: string) =>
      request.mock.calls.filter(
        ([input]) =>
          new URL(String(input), "http://localhost").pathname === path,
      ).length;
    expect(reads("/api/ecommerce/stores")).toBe(category ? 2 : 1);
    expect(reads("/api/billing/currencies")).toBe(1);

    revisedPrice = "11";
    const changed = await service.resolve(url);
    expect(changed.blocks).toContainEqual({
      type: "paragraph",
      text: "Price: 11 USD",
    });
    expect(changed.blocks).not.toEqual(initial.blocks);
    expect(reads("/api/billing/currencies")).toBe(2);
  },
);

it("batches currency-qualified attribute prices for standalone product cards in a blog article", async () => {
  const productCount = 32;
  const priceKeyId = id(1900);
  const formulaKeyId = id(1901);
  const currencyId = id(1902);
  const products = Array.from({ length: productCount }, (_, index) =>
    row(1950 + index, {
      title: { en: `Product ${index}` },
      slug: `product-${index}`,
      kind: "physical",
    }),
  );
  const attributes = products.flatMap((product, index) => [
    row(2000 + index, { number: String(index + 10) }),
    ...Array.from({ length: 5 }, (_, other) =>
      row(2100 + index * 5 + other, { formula: "secret_formula" }),
    ),
  ]);
  const links = products.flatMap((product, index) => [
    relation(2300 + index, {
      productId: product.id,
      attributeId: id(2000 + index),
    }),
    ...Array.from({ length: 5 }, (_, other) =>
      relation(2400 + index * 5 + other, {
        productId: product.id,
        attributeId: id(2100 + index * 5 + other),
      }),
    ),
  ]);
  attributes.push(row(2500, { number: "95000" }));
  links.push(
    relation(3901, {
      productId: products[0].id,
      attributeId: id(2500),
      variant: "hidden",
    }),
  );
  const data = publishedRows({
    "/api/host/pages-to-widgets": [
      relation(10, { pageId: id(1), widgetId: id(2) }),
    ],
    "/api/host/widgets-to-external-widgets": [
      relation(13, {
        widgetId: id(2),
        externalModule: "blog",
        externalWidgetId: id(70),
      }),
    ],
    "/api/blog/widgets-to-website-builder-module-widgets": [],
    "/api/blog/widgets": [
      row(70, {
        variant: "article-overview-ecommerce-module-product-list-card-default",
      }),
    ],
    "/api/blog/articles": [row(71, { slug: "desks", title: { en: "Desks" } })],
    "/api/blog/articles-to-ecommerce-module-products": products.map(
      (product, index) =>
        relation(2600 + index, {
          articleId: id(71),
          ecommerceModuleProductId: product.id,
          orderIndex: index,
        }),
    ),
    "/api/ecommerce/products": products,
    "/api/ecommerce/products-to-file-storage-module-files": [],
    "/api/ecommerce/products-to-attributes": links,
    "/api/ecommerce/attributes": attributes,
    "/api/ecommerce/attribute-keys-to-attributes": [
      ...products.flatMap((_, index) => [
        relation(2700 + index, {
          attributeId: id(2000 + index),
          attributeKeyId: priceKeyId,
        }),
        ...Array.from({ length: 5 }, (_, other) =>
          relation(2800 + index * 5 + other, {
            attributeId: id(2100 + index * 5 + other),
            attributeKeyId: formulaKeyId,
          }),
        ),
      ]),
      relation(3902, { attributeId: id(2500), attributeKeyId: priceKeyId }),
    ],
    "/api/ecommerce/attribute-keys": [
      row(1900, {
        title: { en: "Price" },
        slug: "price",
        type: "price",
        field: "number",
      }),
      row(1901, {
        title: { en: "Formula" },
        slug: "price_formula",
        type: "feature",
        field: "formula",
      }),
    ],
    "/api/ecommerce/attributes-to-billing-module-currencies": [
      ...products.map((_, index) =>
        relation(3000 + index, {
          attributeId: id(2000 + index),
          billingModuleCurrencyId: currencyId,
        }),
      ),
      relation(3100, {
        attributeId: id(2500),
        billingModuleCurrencyId: currencyId,
      }),
    ],
    "/api/billing/currencies": [row(1902, { slug: "eur", symbol: "€" })],
  });
  const request = mockSdk(data);
  const service = reader(page("default", "/blog/[blog.articles.slug]"));
  const prices = (
    blocks: Awaited<ReturnType<typeof service.resolve>>["blocks"],
  ) =>
    blocks.filter(
      (block) => block.type === "paragraph" && block.text.startsWith("Price:"),
    );

  const initial = await service.resolve("/en/blog/desks");
  expect(initial.partial).toBeUndefined();
  expect(prices(initial.blocks)).toEqual(
    products.map((_, index) => ({
      type: "paragraph",
      text: `Price: ${index + 10} EUR`,
    })),
  );
  expect(JSON.stringify(initial.blocks)).not.toMatch(/95000|secret_formula/);
  const reads = (path: string) =>
    request.mock.calls.filter(
      ([input]) => new URL(String(input), "http://localhost").pathname === path,
    ).length;
  expect(reads("/api/ecommerce/products-to-attributes")).toBe(3);
  expect(reads("/api/billing/currencies")).toBe(1);

  attributes[0].number = "101";
  const updated = await service.resolve("/en/blog/desks");
  expect(prices(updated.blocks)[0]).toEqual({
    type: "paragraph",
    text: "Price: 101 EUR",
  });
  expect(prices(updated.blocks).slice(1)).toEqual(
    prices(initial.blocks).slice(1),
  );
});

it("walks a static Blog Widget's saved links with exact guest access", async () => {
  const request = mockSdk(
    publishedRows({
      "/api/host/pages-to-widgets": [
        relation(10, { pageId: id(1), widgetId: id(2) }),
      ],
      "/api/host/widgets-to-external-widgets": [
        relation(13, {
          widgetId: id(2),
          externalModule: "blog",
          externalWidgetId: id(70),
        }),
      ],
      "/api/blog/widgets": [row(70, { variant: "article-overview-linked" })],
      "/api/blog/widgets-to-articles": [
        relation(750, { widgetId: id(70), articleId: id(71), orderIndex: 2 }),
        relation(752, { widgetId: id(70), articleId: id(72), orderIndex: 1 }),
        relation(743, {
          widgetId: id(70),
          articleId: id(73),
          variant: "hidden",
        }),
        relation(749, { widgetId: id(70), articleId: id(74), orderIndex: 2 }),
      ],
      "/api/blog/articles": [
        row(71, { title: { en: "Second" } }),
        row(72, { title: { en: "Restricted" } }),
        row(73, { title: { en: "Hidden placement" } }),
        row(74, { title: { en: "First" } }),
      ],
      "/api/blog/articles-to-website-builder-module-widgets": [],
    }),
    { ["/api/blog/articles/" + id(72)]: 403 },
  );

  const service = reader(page("default", "/module"));
  await expect(service.resolve("/en/module")).resolves.toEqual({
    language: "en",
    blocks: [
      { type: "heading", level: 1, text: "First" },
      { type: "heading", level: 1, text: "Second" },
    ],
  });
  const paths = request.mock.calls.map(
    ([url]) => new URL(String(url), "http://localhost").pathname,
  );
  expect(paths).toContain("/api/blog/articles/" + id(72));
  expect(paths).not.toContain("/api/blog/articles/" + id(73));
  expect(paths).not.toContain("/api/blog/articles");
});

it("projects the exact Blog category and follows public content placements", async () => {
  const data = publishedRows({
    "/api/host/pages-to-widgets": [
      relation(10, { pageId: id(1), widgetId: id(2) }),
    ],
    "/api/host/widgets-to-external-widgets": [
      relation(13, {
        widgetId: id(2),
        externalModule: "blog",
        externalWidgetId: id(70),
      }),
    ],
    "/api/blog/widgets": [
      row(70, {
        variant: "category-overview-default",
        title: { en: "Container label" },
      }),
    ],
    "/api/blog/categories": [
      row(71, {
        title: { en: "Backend" },
        description: { en: "Server architecture" },
        slug: "backend",
      }),
      row(72, {
        title: { en: "Private category" },
        slug: "private",
        variant: "hidden",
      }),
    ],
    "/api/blog/categories-to-website-builder-module-widgets": [
      relation(750, {
        categoryId: id(71),
        websiteBuilderModuleWidgetId: id(73),
      }),
      relation(751, {
        categoryId: id(71),
        websiteBuilderModuleWidgetId: id(74),
        variant: "private",
      }),
    ],
    "/api/blog/categories-to-articles": [],
    "/api/website-builder/widgets": [
      row(73, {
        variant: "content-default",
        title: { en: "Browse the guide" },
      }),
      row(74, {
        variant: "content-default",
        title: { en: "Unpublished note" },
      }),
    ],
  });
  const request = mockSdk(data);
  const service = reader(page("default", "/categories/[blog.categories.slug]"));
  await expect(service.resolve("/en/categories/backend")).resolves.toEqual({
    language: "en",
    blocks: [
      { type: "heading", level: 1, text: "Backend" },
      { type: "paragraph", text: "Server architecture" },
      { type: "heading", level: 2, text: "Browse the guide" },
    ],
  });
  await expect(service.resolve("/en/categories/private")).rejects.toThrow(
    "Not Found",
  );
  expect(request.mock.calls.some(([url]) => String(url).includes(id(74)))).toBe(
    false,
  );
});

it("reads first-page Blog cards without the hidden articles or full bodies", async () => {
  const request = mockSdk(
    publishedRows({
      "/api/host/pages-to-widgets": [
        relation(10, { pageId: id(1), widgetId: id(2) }),
      ],
      "/api/host/widgets-to-external-widgets": [
        relation(13, {
          widgetId: id(2),
          externalModule: "blog",
          externalWidgetId: id(70),
        }),
      ],
      "/api/blog/widgets": [
        row(70, { variant: "article-feed-default", title: { en: "Blog" } }),
      ],
      "/api/blog/widgets-to-website-builder-module-widgets": [],
      "/api/blog/articles": [
        row(71, {
          slug: "hello",
          title: { en: "Public article" },
          subtitle: { en: "Visible preview" },
          description: { en: "Full article body" },
        }),
        row(72, {
          slug: "hidden",
          title: { en: "Hidden article" },
          variant: "hidden",
        }),
        row(73, { slug: "restricted", title: { en: "Denied article" } }),
      ],
    }),
    { [`/api/blog/articles/${id(73)}`]: 403 },
  );

  await expect(reader().resolve("/en")).resolves.toEqual({
    language: "en",
    blocks: [
      { type: "heading", level: 2, text: "Blog" },
      { type: "heading", level: 3, text: "Public article" },
      { type: "paragraph", text: "Visible preview" },
      { type: "link", text: "Public article", href: "/en/blog/articles/hello" },
    ],
  });
  expect(request.mock.calls.some(([url]) => String(url).includes(id(72)))).toBe(
    false,
  );
  expect(
    request.mock.calls.some(([url]) =>
      String(url).includes("articles-to-website-builder"),
    ),
  ).toBe(false);
});

it("requires a public body and publishes shared Layout blocks separately", async () => {
  const layout = {
    "/api/host/pages-to-layouts": [
      relation(41, { pageId: id(1), layoutId: id(42) }),
    ],
    "/api/host/layouts": [row(42)],
    "/api/host/layouts-to-widgets": [
      relation(43, { layoutId: id(42), widgetId: id(3) }),
    ],
    "/api/website-builder/widgets-to-features": [],
  };
  mockSdk(
    publishedRows({
      ...layout,
      "/api/host/pages-to-widgets": [
        relation(44, { pageId: id(1), widgetId: id(2) }),
      ],
    }),
  );
  await expect(reader().resolve("/en")).resolves.toEqual({
    language: "en",
    blocks: [{ type: "heading", level: 1, text: "Build a project" }],
    chrome: [{ type: "heading", level: 2, text: "Steps" }],
  });

  jest.restoreAllMocks();
  mockSdk(publishedRows({ ...layout, "/api/host/pages-to-widgets": [] }));
  await expect(reader().resolve("/en")).rejects.toThrow("Not Found");
});

it("merges a Startup variant without publishing sensitive fields or reading unmounted modules", async () => {
  const owner = contentModules["website-builder"];
  const base = owner.models.widget;
  const extension: IContentModule = {
    ...owner,
    models: {
      ...owner.models,
      widget: defineMarkdownModel(base, {
        variants: {
          "startup-introduction": {
            leaf: true,
            fields: {
              title: 2,
              titleField: "headline",
              paragraphs: [
                "summary",
                "adminTitle",
                "metadata",
                "privateDigest",
              ],
            },
          },
        },
      }),
    },
  };
  const pages = { findByUrl: async () => page() };
  const sdk = mockSdk(
    publishedRows({
      "/api/website-builder/widgets": [
        row(21, { variant: "content-hero", title: { en: "Base hero" } }),
        row(22, {
          variant: "startup-introduction",
          headline: { en: "Extension heading" },
          summary: { en: "Extension summary" },
          adminTitle: "Internal title",
          metadata: { en: "Metadata" },
          privateDigest: "Private digest",
        }),
      ],
    }),
  );
  const mounts = new Set(["host", "website-builder"]);
  const original = new Service(pages);
  original.configureModules(mounts);
  await expect(original.resolve("/en")).resolves.toEqual({
    language: "en",
    blocks: [{ type: "heading", level: 1, text: "Base hero" }],
  });

  const extended = new Service(pages);
  extended.configureModules(mounts, { "website-builder": extension });
  await expect(extended.resolve("/en")).resolves.toEqual({
    language: "en",
    blocks: [
      { type: "heading", level: 2, text: "Extension heading" },
      { type: "paragraph", text: "Extension summary" },
      { type: "heading", level: 1, text: "Base hero" },
    ],
  });
  expect(
    sdk.mock.calls.some(([url]) => String(url).includes("/api/rbac/")),
  ).toBe(false);
  extended.configureModules(mounts);
  await expect(extended.resolve("/en")).resolves.toEqual({
    language: "en",
    blocks: [{ type: "heading", level: 1, text: "Base hero" }],
  });
});

it("rejects colliding route declarations", () => {
  const blog = contentModules.blog;
  expect(() =>
    createContentPolicy({
      blog: {
        ...blog,
        models: {
          ...blog.models,
          category: { ...blog.models.category, routeSource: "blog.articles" },
        },
      },
    }),
  ).toThrow("Duplicate public content route source blog.articles");
});

it("follows a public relation row as a node and stops at a hidden relation", async () => {
  const host = contentModules.host;
  const labels = [
    relation(51, { widgetId: id(2), label: "Visible placement" }),
    relation(52, {
      widgetId: id(2),
      label: "Hidden placement",
      variant: "hidden",
    }),
  ];
  const documentRelations = jest.fn(async () => [
    relation(53, { labelId: id(51), documentId: id(55) }),
    relation(54, { labelId: id(52), documentId: id(56) }),
  ]);
  const extension: IContentModule = {
    models: {
      ...host.models,
      document: {
        api: {
          find: async () => [
            row(55, { title: "Nested document" }),
            row(56, { title: "Hidden document" }),
          ],
        },
        variants: { default: { fields: { title: 2 } } },
      },
    },
    relations: {
      ...host.relations,
      "widgets-to-labels": {
        api: { find: async () => labels },
        variants: {
          default: {
            parent: "host/models/widget",
            parentKey: "widgetId",
            childKey: "id",
            source: "host/relations/widgets-to-labels",
          },
        },
        nodes: {
          default: { fields: { paragraphs: ["label"] } },
          hidden: { fields: { paragraphs: ["label"] } },
        },
      },
      "labels-to-documents": {
        api: { find: documentRelations },
        variants: {
          default: {
            parent: "host/relations/widgets-to-labels",
            parentKey: "labelId",
            childKey: "documentId",
            source: "host/models/document",
          },
        },
      },
    },
  };
  mockSdk(
    publishedRows({
      "/api/host/pages-to-widgets": [
        relation(41, { pageId: id(1), widgetId: id(2) }),
      ],
      "/api/host/widgets-to-external-widgets": [],
    }),
  );
  const service = new Service({ findByUrl: async () => page() });
  service.configureModules(new Set(["host"]), { host: extension });
  await expect(service.resolve("/en")).resolves.toEqual({
    language: "en",
    blocks: [
      { type: "paragraph", text: "Visible placement" },
      { type: "heading", level: 2, text: "Nested document" },
    ],
  });
  expect(documentRelations).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          and: expect.arrayContaining([
            { column: "labelId", method: "inArray", value: [id(51)] },
          ]),
        },
      }),
    }),
  );
});

it("requires every named route binding to remain attached to body content", async () => {
  const data = publishedRows({
    "/api/host/pages-to-widgets": [
      relation(10, { pageId: id(1), widgetId: id(2) }),
      relation(11, { pageId: id(1), widgetId: id(3) }),
    ],
    "/api/host/widgets-to-external-widgets": [
      relation(13, {
        widgetId: id(2),
        externalModule: "blog",
        externalWidgetId: id(70),
      }),
      relation(14, {
        widgetId: id(3),
        externalModule: "blog",
        externalWidgetId: id(80),
      }),
    ],
    "/api/blog/widgets": [
      row(70, { variant: "article-overview-default" }),
      row(80, { variant: "category-overview-default" }),
    ],
    "/api/blog/articles": [
      row(71, { title: { en: "Article" }, slug: "guide" }),
    ],
    "/api/blog/categories": [
      row(81, { title: { en: "Category" }, slug: "dev" }),
    ],
    "/api/blog/articles-to-website-builder-module-widgets": [],
    "/api/blog/categories-to-website-builder-module-widgets": [],
    "/api/blog/categories-to-articles": [],
  });
  const content = reader(
    page("default", "/catalog/[blog.articles.slug]/[blog.categories.slug]"),
  );
  mockSdk(data);
  await expect(content.resolve("/en/catalog/guide/dev")).resolves.toMatchObject(
    {
      blocks: [
        { type: "heading", level: 1, text: "Article" },
        { type: "heading", level: 1, text: "Category" },
      ],
    },
  );
  jest.restoreAllMocks();
  mockSdk({
    ...data,
    "/api/blog/widgets": data["/api/blog/widgets"].slice(0, 1),
  });
  await expect(content.resolve("/en/catalog/guide/dev")).rejects.toThrow(
    "Not Found",
  );
});

describe("anonymous Markdown reads across requests", () => {
  function fixture(api: Partial<IContentSdk>, limits: { rows?: number } = {}) {
    class CachedService extends Service {
      protected createLimits() {
        return { ...super.createLimits(), ...limits };
      }

      protected createReadCacheOptions() {
        return { ...super.createReadCacheOptions(), enabled: true };
      }
    }

    const versions = { record: "1", permission: "1" };
    jest
      .spyOn(ConsistencyStore.prototype, "versions")
      .mockImplementation(async () => ({ ...versions }));
    const relations = jest.fn(
      async (props: Parameters<IContentSdk["find"]>[0]) => {
        const context = consistencyContext.getStore()!;
        context.dependencies.set("permission", versions.permission);
        props?.onCollectionRead?.([id(10)]);
        return [relation(10, { pageId: id(1), widgetId: id(2) })];
      },
    );
    const service = new CachedService({
      findByUrl: async () => ({ ...page(), title: "Cover" }),
    });
    service.configureModules(new Set(["host"]), {
      host: {
        models: {
          page: { variants: { default: { fields: { title: 1 } } } },
          widget: {
            api: { find: async () => [], ...api },
            requireExactRead: !!api.findById && !api.find,
            variants: { default: { fields: { title: 2 } } },
          },
        },
        relations: {
          "pages-to-widgets": {
            api: {
              find: relations,
            },
            variants: {
              default: {
                parent: "host/models/page",
                parentKey: "pageId",
                source: "host/models/widget",
                childKey: "widgetId",
              },
            },
          },
        },
      },
    });

    function scoped<T>(read: () => Promise<T>) {
      return consistencyContext.run(
        {
          dependencies: new Map(),
          resources: new Set(),
          complete: true,
          isCurrent: () => true,
          isCovered: async () => true,
        },
        read,
      );
    }
    const resolve = () =>
      scoped(async () => {
        const { blocks } = await service.resolve("/en");
        return blocks.map((block) => "text" in block && block.text);
      });
    const published = (language = "en") =>
      scoped(() =>
        service.isPublished({ page: page(), language, pathname: "/" }),
      );

    return { resolve, versions, published };
  }

  it("reuses a published locale in one validated read and rechecks access after revocation", async () => {
    const find = jest.fn(async (props: Parameters<IContentSdk["find"]>[0]) => {
      const scope = consistencyContext.getStore()!;
      scope.dependencies.set("record", versions.record);
      scope.dependencies.set("permission", versions.permission);
      const visible = versions.permission === "1";
      props?.onCollectionRead?.(visible ? [id(2)] : []);
      return visible ? [row(2, { title: "Available" })] : [];
    });
    const { published, versions } = fixture({ find });
    const validate = jest.mocked(ConsistencyStore.prototype.versions);
    await expect(published()).resolves.toBe(true);
    validate.mockClear();
    await expect(published()).resolves.toBe(true);
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate).toHaveBeenCalledWith(
      expect.arrayContaining(["record", "permission"]),
    );
    validate.mockClear();
    await expect(published("ru")).resolves.toBe(true);
    expect(validate.mock.calls.length).toBeGreaterThan(1);
    versions.record = "2";
    await expect(published()).resolves.toBe(true);
    expect(find).toHaveBeenCalledTimes(2);
    versions.permission = "2";
    await expect(published()).resolves.toBe(false);
  });

  it("retries the publication check when a dependency snapshot is incomplete", async () => {
    const find = jest.fn(async (props: Parameters<IContentSdk["find"]>[0]) => {
      consistencyContext.getStore()!.complete = false;
      props?.onCollectionRead?.([id(2)]);
      return [row(2, { title: "Available" })];
    });
    const { published } = fixture({ find });
    await expect(published()).resolves.toBe(true);
    await expect(published()).resolves.toBe(true);
    expect(find).toHaveBeenCalledTimes(2);
  });

  it("reuses a complete batch until its data or permission changes", async () => {
    let title = "Before";
    let allowed = true;
    const find = jest.fn(async (props: Parameters<IContentSdk["find"]>[0]) => {
      const context = consistencyContext.getStore()!;
      context.dependencies.set("record", versions.record);
      context.dependencies.set("permission", versions.permission);
      props?.onCollectionRead?.([id(2)]);
      return allowed ? [row(2, { title })] : [];
    });
    const { resolve, versions } = fixture({ find });
    await expect(Promise.all([resolve(), resolve()])).resolves.toEqual([
      ["Cover", "Before"],
      ["Cover", "Before"],
    ]);
    expect(find).toHaveBeenCalledTimes(1);
    versions.record = "2";
    title = "After";
    await expect(resolve()).resolves.toEqual(["Cover", "After"]);
    versions.permission = "2";
    allowed = false;
    await expect(resolve()).resolves.toEqual(["Cover"]);
    // The metadata still listed a denied ID, so no complete page was saved.
    allowed = true;
    await expect(resolve()).resolves.toEqual(["Cover", "After"]);
  });

  it("reuses a confirmed empty collection until a newly visible record changes its version", async () => {
    const find = jest.fn(async (props: Parameters<IContentSdk["find"]>[0]) => {
      consistencyContext
        .getStore()!
        .dependencies.set("record", versions.record);
      props?.onCollectionRead?.();
      return versions.record === "1" ? [] : [row(2, { title: "New" })];
    });
    const { resolve, versions } = fixture({ find });
    await expect(resolve()).resolves.toEqual(["Cover"]);
    await expect(resolve()).resolves.toEqual(["Cover"]);
    expect(find).toHaveBeenCalledTimes(1);
    versions.record = "2";
    await expect(resolve()).resolves.toEqual(["Cover", "New"]);
  });

  it("applies the current row limit even to a previously cached batch", async () => {
    const limits = { rows: 2 };
    const { resolve } = fixture(
      {
        find: async (props) => {
          consistencyContext.getStore()!.dependencies.set("record", "1");
          props?.onCollectionRead?.();
          return [row(2, { title: "Available" })];
        },
      },
      limits,
    );
    await expect(resolve()).resolves.toEqual(["Cover", "Available"]);
    limits.rows = 1;
    await expect(resolve()).rejects.toThrow("row limit");
    limits.rows = 2;
    await expect(resolve()).resolves.toEqual(["Cover", "Available"]);
  });

  it("retries an exact read after denial or failure without sharing it with a concurrent caller", async () => {
    const findById = jest
      .fn(async () => {
        consistencyContext.getStore()!.dependencies.set("permission", "1");
        return row(2, { title: "Available" });
      })
      .mockRejectedValueOnce({ status: 403 })
      .mockRejectedValueOnce(new Error("Service unavailable"));
    const { resolve } = fixture({ findById });
    await expect(Promise.allSettled([resolve(), resolve()])).resolves.toEqual([
      { status: "fulfilled", value: ["Cover"] },
      { status: "rejected", reason: new Error("Service unavailable") },
    ]);
    await expect(resolve()).resolves.toEqual(["Cover", "Available"]);
    await expect(resolve()).resolves.toEqual(["Cover", "Available"]);
    expect(findById).toHaveBeenCalledTimes(3);
  });

  it("never reuses reads with missing Consistency metadata or a custom find-only reader", async () => {
    let title = "Original";
    const find = async () => {
      const context = consistencyContext.getStore()!;
      context.dependencies.set("record", "1");
      return [row(2, { title })];
    };
    const parentApi = factory<IContentRecord>({
      host: "https://example.test",
      route: "/api/host/widgets",
    });
    const custom = fixture({ ...parentApi, find });
    const incomplete = fixture({
      find: async (props) => {
        consistencyContext.getStore()!.complete = false;
        props?.onCollectionRead?.();
        return find();
      },
    });
    for (const { resolve } of [custom, incomplete]) {
      title = "Original";
      await expect(resolve()).resolves.toEqual(["Cover", "Original"]);
      title = "Revised";
      await expect(resolve()).resolves.toEqual(["Cover", "Revised"]);
    }
  });
});
