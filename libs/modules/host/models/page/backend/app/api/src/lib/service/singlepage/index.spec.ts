import { Service } from "./index";
import { Service as RoutingService } from "./routing";
import { sitemapUrls } from "@sps/shared-utils";

jest.mock("@sps/shared-configuration", () => ({
  ...jest.requireActual("@sps/shared-configuration"),
  internationalization: {
    languages: [{ code: "en" }, { code: "ru" }],
    defaultLanguage: { code: "en" },
  },
}));

function create(pages: any[]) {
  const service = Object.create(Service.prototype) as Service;
  service.find = jest.fn(async () => pages) as any;
  service.findById = jest.fn(async ({ id }) =>
    pages.find((page) => page.id === id),
  ) as any;
  service.routing = {
    resolve: RoutingService.prototype.resolve,
    usesPublicAuthorRoute: RoutingService.prototype.usesPublicAuthorRoute,
    publicAuthor: jest.fn(),
    publicAuthorIds: jest.fn(),
    enumerate: jest.fn((name) => service.routing.all(name)),
    find: jest.fn(),
    findById: jest.fn(),
    all: jest.fn().mockResolvedValue([]),
  } as unknown as RoutingService;
  return service;
}
const paths = async (service: Service) =>
  (await service.urls()).map(({ url }) => ({ url }));
const page = (values: object = {}) => ({
  id: "page",
  variant: "default",
  language: "ru",
  url: "/about",
  ...values,
});

it("indexes saved published Pages independently of URL prefixes", async () => {
  const service = create([
    page({ url: "/ai-chat/public" }),
    page({ id: "contacts", url: "/contacts" }),
  ]);
  expect(await paths(service)).toEqual([
    { url: "/contacts" },
    { url: "/ai-chat/public" },
  ]);
});
it.each(["hidden", "draft"])(
  "returns 404 and omits %s Pages",
  async (variant) => {
    const service = create([page({ variant })]);
    await expect(service.findByUrl({ url: "/about" })).rejects.toThrow(
      "Not Found",
    );
    expect(await paths(service)).toEqual([]);
  },
);
it("keeps noindex route shells available without reading authenticated data", async () => {
  const service = create([
    page({ variant: "noindex", url: "/private/[custom.items.id]" }),
  ]);
  expect(await service.findByUrl({ url: "/private/one" })).toMatchObject({
    routeParams: { "custom.items.id": "one" },
  });
  expect(service.routing.find).not.toHaveBeenCalled();
  expect(await paths(service)).toEqual([]);
});
it.each(["hidden", "draft", "noindex"])(
  "validates the concrete public record before previewing a saved %s Page as indexable",
  async (variant) => {
    const saved = page({
      variant,
      url: "/news/[custom.items.slug]",
    });
    const service = create([saved]);
    const record = { id: "real-item", slug: "real", variant: "default" };
    jest
      .mocked(service.routing.find)
      .mockImplementation(async (_name, params) => {
        return params?.filters?.and?.[0]?.value === "real" ? [record] : [];
      });
    const draft = { id: saved.id, variant: "default" };
    const resolved = new Map();
    await expect(
      service.previewByUrl({ url: "/news/real", page: draft }, resolved),
    ).resolves.toMatchObject({
      id: saved.id,
      variant: "default",
      routeParams: { "custom.items.slug": "real" },
    });
    expect(resolved.get("custom.items.slug")).toEqual(record);
    await expect(
      service.previewByUrl({ url: "/news/missing", page: draft }),
    ).rejects.toThrow("Not Found");
    expect(saved.variant).toBe(variant);
  },
);
it.each(["hidden", "draft", "noindex"])(
  "keeps a private route shell available when previewing variant %s without guest data",
  async (variant) => {
    const saved = page({ url: "/news/[custom.items.slug]" });
    const service = create([saved]);
    jest.mocked(service.routing.find).mockResolvedValue([]);
    await expect(
      service.previewByUrl({
        url: "/news/missing",
        page: { id: saved.id, variant },
      }),
    ).resolves.toMatchObject({
      id: saved.id,
      variant,
      routeParams: { "custom.items.slug": "missing" },
    });
    expect(service.routing.find).not.toHaveBeenCalled();
    await expect(service.findByUrl({ url: "/news/missing" })).rejects.toThrow(
      "Not Found",
    );
  },
);
it("keeps the saved route mask and priority when the authenticated editor previews a Page", async () => {
  const selected = page({
    id: "mask",
    variant: "hidden",
    url: "/news/[custom.items.slug]",
  });
  const service = create([
    selected,
    page({ id: "specific", variant: "noindex", url: "/news/about" }),
  ]);
  const draft = { id: selected.id, variant: "default" };
  await expect(
    service.previewByUrl({
      url: "/news/about",
      page: draft,
    }),
  ).rejects.toThrow("Not Found");
  await expect(
    service.previewByUrl({
      url: "/unrelated",
      page: draft,
    }),
  ).rejects.toThrow("Not Found");
  await expect(
    service.previewByUrl({
      url: selected.url,
      page: draft,
    }),
  ).rejects.toThrow("Validation error");
  await expect(
    service.previewByUrl({
      url: "/news/about",
      page: { ...draft, id: "missing" },
    }),
  ).rejects.toThrow("Not Found");
  expect(service.routing.find).not.toHaveBeenCalled();
  await expect(
    service.findByUrl({ url: "/news/about" }),
  ).resolves.toMatchObject({
    id: "specific",
  });
  await expect(service.findByUrl({ url: "/news/real" })).rejects.toThrow(
    "Not Found",
  );
});
it("uses registered route sources for new modules without an SEO collection list", async () => {
  const service = create([page({ url: "/portfolio/[custom.projects.slug]" })]);
  jest
    .mocked(service.routing.all)
    .mockResolvedValue([{ id: "one", slug: "new-work" }]);
  expect(await paths(service)).toEqual([{ url: "/portfolio/new-work" }]);
  jest
    .mocked(service.routing.find)
    .mockResolvedValue([{ id: "one", slug: "new-work" }]);
  expect(await service.findByUrl({ url: "/portfolio/new-work" })).toMatchObject(
    { routeParams: { "custom.projects.slug": "new-work" } },
  );
  jest.mocked(service.routing.find).mockResolvedValue([]);
  await expect(
    service.findByUrl({ url: "/portfolio/missing" }),
  ).rejects.toThrow("Not Found");
});
it("filters hidden and draft route records and preserves sold detail URLs", async () => {
  const service = create([
    page({ url: "/products/[ecommerce.products.slug]" }),
  ]);
  const records = [
    { id: "one", slug: "hidden", variant: "hidden" },
    { id: "two", slug: "draft", variant: "draft" },
    { id: "three", slug: "sold", variant: "sold" },
    { id: "four", slug: "noindex", variant: "noindex" },
  ];
  jest.mocked(service.routing.enumerate).mockResolvedValue(records);
  jest
    .mocked(service.routing.find)
    .mockImplementation(async (_name, params) => {
      const slug = params?.filters?.and?.[0]?.value;
      return records.filter((record) => record.slug === slug);
    });
  await expect(service.findByUrl({ url: "/products/hidden" })).rejects.toThrow(
    "Not Found",
  );
  await expect(service.findByUrl({ url: "/products/draft" })).rejects.toThrow(
    "Not Found",
  );
  await expect(
    service.findByUrl({ url: "/products/sold" }),
  ).resolves.toMatchObject({
    routeParams: { "ecommerce.products.slug": "sold" },
  });
  await expect(
    service.findByUrl({ url: "/products/noindex" }),
  ).resolves.toMatchObject({
    routeParams: { "ecommerce.products.slug": "noindex" },
  });
  expect(await paths(service)).toEqual([{ url: "/products/sold" }]);
});
it("prefers exact static Pages before route masks", async () => {
  const service = create([
    page({ id: "mask", url: "/[custom.items.slug]" }),
    page(),
  ]);
  expect((await service.findByUrl({ url: "/about" })).id).toBe("page");
  expect(service.routing.find).not.toHaveBeenCalled();
});
it("resolves ID masks through the exact resource without reading its collection", async () => {
  const service = create([page({ url: "/authors/[custom.profiles.id]" })]);
  jest.mocked(service.routing.findById).mockResolvedValue({ id: "public" });
  expect(await service.findByUrl({ url: "/authors/public" })).toMatchObject({
    routeParams: { "custom.profiles.id": "public" },
  });
  expect(service.routing.findById).toHaveBeenCalledWith(
    "custom.profiles",
    "public",
  );
  expect(service.routing.find).not.toHaveBeenCalled();
  jest.mocked(service.routing.findById).mockResolvedValue(undefined);
  await expect(service.findByUrl({ url: "/authors/missing" })).rejects.toThrow(
    "Not Found",
  );
  jest.mocked(service.routing.findById).mockRejectedValue({ status: 403 });
  await expect(service.findByUrl({ url: "/authors/private" })).rejects.toEqual({
    status: 403,
  });
});
it("resolves and enumerates a relocated public author Page through the author reader", async () => {
  const service = create([page({ url: "/writers/[social.profiles.id]" })]);
  const id = "61ed455d-8cce-458f-9992-a12e1fcb449a";
  jest
    .mocked(service.routing.publicAuthor)
    .mockResolvedValueOnce({ id } as any);
  jest.mocked(service.routing.publicAuthorIds).mockResolvedValue([id]);

  await expect(
    service.findByUrl({ url: `/writers/${id}` }),
  ).resolves.toMatchObject({
    routeParams: { "social.profiles.id": id },
  });
  jest.mocked(service.routing.publicAuthor).mockResolvedValue(null);
  await expect(service.findByUrl({ url: `/writers/${id}` })).rejects.toThrow(
    "Not Found",
  );
  expect(await paths(service)).toEqual([{ url: `/writers/${id}` }]);
  expect(service.routing.findById).not.toHaveBeenCalled();
  expect(service.routing.enumerate).not.toHaveBeenCalled();
});
it("keeps a noindex profile route shell independent of the public author reader", async () => {
  const service = create([
    page({ variant: "noindex", url: "/account/[social.profiles.id]" }),
  ]);
  await expect(
    service.findByUrl({ url: "/account/private" }),
  ).resolves.toMatchObject({
    routeParams: { "social.profiles.id": "private" },
  });
  expect(service.routing.publicAuthor).not.toHaveBeenCalled();
  expect(service.routing.findById).not.toHaveBeenCalled();
});
it("expands pagination through the Page route constructor and keeps page 1 unnumbered", async () => {
  const service = create([page({ url: "/news/[custom.posts.:pagination:2]" })]);
  jest
    .mocked(service.routing.all)
    .mockResolvedValue([
      { id: "a" },
      { id: "b" },
      { id: "c" },
      { id: "d" },
      { id: "e" },
    ]);
  expect(await paths(service)).toEqual([
    { url: "/news" },
    { url: "/news/2" },
    { url: "/news/3" },
  ]);
  await expect(service.findByUrl({ url: "/news/4" })).rejects.toThrow(
    "Not Found",
  );
});
it("does not impose cross-model association requirements on Page masks", async () => {
  const service = create([
    page({ url: "/[custom.groups.slug]/[custom.items.slug]" }),
  ]);
  jest
    .mocked(service.routing.all)
    .mockImplementation(async (name) =>
      name === "custom.groups"
        ? [{ id: "g", slug: "group" }]
        : [{ id: "i", slug: "item" }],
    );
  expect(await paths(service)).toEqual([{ url: "/group/item" }]);
});
it("does not turn source outages into a partial successful sitemap", async () => {
  const service = create([page({ url: "/[custom.items.slug]" })]);
  jest.mocked(service.routing.all).mockRejectedValue(new Error("offline"));
  await expect(service.urls()).rejects.toThrow("offline");
});
it("omits unavailable anonymous source enumerations without using credentials", async () => {
  const service = create([page({ url: "/[custom.items.slug]" })]);
  jest.mocked(service.routing.enumerate).mockResolvedValue([]);
  expect(await paths(service)).toEqual([]);
});
it("retains legacy scalar route lookups and returns null for a missing segment", async () => {
  const service = create([
    page({ variant: "noindex", url: "/private/[custom.items.id]" }),
  ]);
  expect(
    await service.urlSegmentValue({
      url: "/private/one",
      segment: "custom.items.id",
    }),
  ).toBe("one");
  expect(
    await service.urlSegmentValue({
      url: "/private/one",
      segment: "other.id",
    }),
  ).toBeNull();
});

it("does not let a generic mask override an explicitly hidden static Page", async () => {
  const service = create([
    page({ variant: "hidden" }),
    page({ id: "mask", url: "/[custom.items.slug]" }),
  ]);
  await expect(service.findByUrl({ url: "/about" })).rejects.toThrow(
    "Not Found",
  );
  expect(service.routing.find).not.toHaveBeenCalled();
});

it.each(["hidden", "draft"])(
  "does not reintroduce a %s Page through a generic sitemap mask",
  async (variant) => {
    const service = create([
      page({ variant }),
      page({ id: "ru-mask", url: "/[custom.items.slug]" }),
      page({ id: "en-mask", url: "/[custom.items.slug]" }),
    ]);
    jest.mocked(service.routing.all).mockResolvedValue([
      { id: "one", slug: "about" },
      { id: "two", slug: "contacts" },
    ]);
    expect(await paths(service)).toEqual([{ url: "/contacts" }]);
  },
);

it("lists accessible noindex pages while preserving the most specific Page policy", async () => {
  const service = create([
    page({ variant: "noindex" }),
    page({ id: "mask", url: "/[custom.items.slug]" }),
  ]);
  jest.mocked(service.routing.all).mockResolvedValue([
    { id: "item", slug: "about" },
    { id: "other", slug: "contacts" },
  ]);
  expect(await service.urls()).toEqual([
    { url: "/about", pageId: "page", variant: "noindex" },
    { url: "/contacts", pageId: "mask", variant: "default" },
  ]);
});
it("expands exact public IDs supplied by the route source without a model allowlist", async () => {
  const service = create([page({ url: "/people/[custom.people.id]" })]);
  jest.mocked(service.routing.enumerate).mockResolvedValue([{ id: "public" }]);
  expect(await service.urls()).toEqual([
    { url: "/people/public", pageId: "page", variant: "default" },
  ]);
  expect(service.routing.enumerate).toHaveBeenCalledWith("custom.people", "id");
});

it("applies the Page's guest content requirement only to its own route and locale", async () => {
  const service = create([
    page({
      id: "restricted",
      url: "/details/[custom.items.slug]",
      metadata: { indexing: { requirePublicContent: true } },
    }),
    page({ id: "catalog", url: "/catalog/[custom.items.slug]" }),
  ]);
  jest.mocked(service.routing.enumerate).mockResolvedValue([
    { id: "one", slug: "available", variant: "default" },
    { id: "two", slug: "unavailable", variant: "default" },
  ]);
  const isPublished = jest.fn(
    async ({ pathname, language }) =>
      pathname === "/details/available" && language === "en",
  );
  Object.defineProperty(service, "content", { value: { isPublished } });

  const entries = await service.urls();
  expect(entries).toEqual([
    { url: "/catalog/available", pageId: "catalog", variant: "default" },
    { url: "/catalog/unavailable", pageId: "catalog", variant: "default" },
    {
      url: "/details/available",
      pageId: "restricted",
      variant: "default",
      languages: ["en"],
    },
    {
      url: "/details/unavailable",
      pageId: "restricted",
      variant: "default",
      languages: [],
    },
  ]);
  expect(isPublished).toHaveBeenCalledTimes(4);
  expect(isPublished).toHaveBeenCalledWith(
    expect.objectContaining({
      pathname: "/details/available",
      resolvedIds: new Map([["custom.items.slug", "one"]]),
      page: expect.objectContaining({
        routeParams: { "custom.items.slug": "available" },
      }),
    }),
  );
  expect(sitemapUrls(entries, ["en", "ru"], "https://example.test")).toEqual([
    "https://example.test/en/catalog/available",
    "https://example.test/en/catalog/unavailable",
    "https://example.test/en/details/available",
    "https://example.test/ru/catalog/available",
    "https://example.test/ru/catalog/unavailable",
  ]);
});

it("preserves ambiguous slugs as an unresolved binding and checks each candidate without re-enumerating", async () => {
  const service = create([
    page({
      url: "/details/[custom.items.slug]",
      metadata: { indexing: { requirePublicContent: true } },
    }),
  ]);
  jest.mocked(service.routing.enumerate).mockResolvedValue([
    { id: "one", slug: "ambiguous", variant: "default" },
    { id: "two", slug: "ambiguous", variant: "hidden" },
    { id: "three", slug: "unique", variant: "default" },
  ]);
  const isPublished = jest.fn(async ({ resolvedIds }) =>
    Boolean(resolvedIds.get("custom.items.slug")),
  );
  Object.defineProperty(service, "content", { value: { isPublished } });
  const entries = await service.urls();
  expect(sitemapUrls(entries, ["en", "ru"], "https://example.test")).toEqual([
    "https://example.test/en/details/unique",
    "https://example.test/ru/details/unique",
  ]);
  expect(service.routing.enumerate).toHaveBeenCalledTimes(1);
  expect(isPublished).toHaveBeenCalledWith(
    expect.objectContaining({
      resolvedIds: new Map([["custom.items.slug", undefined]]),
    }),
  );
});

it("retains a static Page's indexing exclusion when a broader mask can produce the same path", async () => {
  const service = create([
    page({ metadata: { indexing: { requirePublicContent: true } } }),
    page({ id: "mask", url: "/[custom.items.slug]" }),
  ]);
  jest.mocked(service.routing.enumerate).mockResolvedValue([
    { id: "one", slug: "about", variant: "default" },
    { id: "two", slug: "contacts", variant: "default" },
  ]);
  const isPublished = jest.fn().mockResolvedValue(false);
  Object.defineProperty(service, "content", { value: { isPublished } });
  const entries = await service.urls();
  expect(sitemapUrls(entries, ["en", "ru"], "https://example.test")).toEqual([
    "https://example.test/en/contacts",
    "https://example.test/ru/contacts",
  ]);
  expect(entries[0]).toMatchObject({
    url: "/about",
    pageId: "page",
    languages: [],
  });
});

it("propagates guest content failures while expanding configured Pages", async () => {
  const service = create([
    page({ metadata: { indexing: { requirePublicContent: true } } }),
  ]);
  const isPublished = jest.fn().mockRejectedValue(new Error("source offline"));
  Object.defineProperty(service, "content", { value: { isPublished } });
  await expect(service.urls()).rejects.toThrow("source offline");
});
