/**
 * BDD Suite: Host Page resolution and URL enumeration.
 * Given: configured Page masks, redirects and public route records.
 * When: an editor saves a Page or a visitor or indexing consumer resolves URLs.
 * Then: redirect validation, route ownership and visibility are preserved.
 */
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
  service.find = jest.fn(async (props: Parameters<Service["find"]>[0]) => {
    const filters = props?.params?.filters?.and ?? [];
    return pages.filter((page) =>
      filters.every(
        (filter) =>
          filter.method !== "eq" || page[filter.column] === filter.value,
      ),
    );
  }) as any;
  service.findById = jest.fn(async ({ id }) =>
    pages.find((page) => page.id === id),
  ) as any;
  service.routing = {
    resolve: RoutingService.prototype.resolve,
    usesPublicAuthorRoute: RoutingService.prototype.usesPublicAuthorRoute,
    serviceProductIds: jest.fn(),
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

const redirectMetadata = (redirectTo: string, redirectStatus = 301) => ({
  indexing: { redirectTo, redirectStatus },
});

function writablePages(pages: any[] = []) {
  const service = create(pages);
  const repository = {
    withRedirectWrite: jest.fn(async (operation: () => Promise<unknown>) =>
      operation(),
    ),
    insert: jest.fn(async (data: object) => {
      const saved = page(data);
      pages.push(saved);
      return saved;
    }),
    updateFirstByField: jest.fn(
      async (_column: string, id: string, data: object) => {
        const saved = pages.find((candidate) => candidate.id === id);
        if (saved) {
          Object.assign(saved, data);
        }
        return saved;
      },
    ),
    find: jest.fn(async () => []),
  };
  service.repository = repository as unknown as Service["repository"];
  return { service, repository };
}

describe("Page redirects", () => {
  it("saves a permanent redirect and resolves only active redirect rules", async () => {
    const { service, repository } = writablePages([
      page({
        id: "inactive",
        url: "/inactive",
        metadata: redirectMetadata("/new"),
      }),
    ]);

    await expect(
      service.create({
        data: {
          url: "/old",
          variant: "redirect",
          metadata: redirectMetadata("/new", 308),
        },
      }),
    ).resolves.toMatchObject({
      url: "/old",
      variant: "redirect",
      metadata: redirectMetadata("/new", 308),
    });
    expect(repository.withRedirectWrite).toHaveBeenCalledTimes(1);
    await expect(service.redirectByUrl("/old")).resolves.toEqual({
      destination: "/new",
      status: 308,
    });
    jest.mocked(service.find).mockClear();
    await expect(service.redirectByUrl("/inactive")).resolves.toBeUndefined();
    expect(service.find).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a dynamic mask", "/[custom.items.slug]", redirectMetadata("/new")],
    ["an invalid source type", null, redirectMetadata("/new")],
    ["a missing destination", "/old", {}],
    ["an unsupported status", "/old", redirectMetadata("/new", 302)],
    ["a same-Page destination", "/old", redirectMetadata("/ru/old")],
  ])("rejects %s before creating a redirect", async (_name, url, metadata) => {
    const { service, repository } = writablePages();
    await expect(
      service.create({ data: { variant: "redirect", url, metadata } }),
    ).rejects.toThrow("Validation error");
    expect(repository.insert).not.toHaveBeenCalled();
  });

  it("rejects cycles through any other active redirect on creation or activation", async () => {
    const saved = page({
      url: "/old",
      metadata: redirectMetadata("/second"),
    });
    const second = page({
      id: "second",
      url: "/second",
      variant: "redirect",
      metadata: redirectMetadata("/old"),
    });
    const { service, repository } = writablePages([second, saved]);
    await expect(
      service.update({ id: "page", data: { variant: "redirect" } }),
    ).rejects.toThrow("Validation error");
    expect(repository.updateFirstByField).not.toHaveBeenCalled();
    expect(saved.variant).toBe("default");

    const creating = writablePages([second]);
    const data = {
      url: "/old",
      variant: "redirect",
      metadata: redirectMetadata("/second"),
    };
    await expect(creating.service.create({ data })).rejects.toThrow(
      "Validation error",
    );
    await expect(creating.service.findOrCreate({ data })).rejects.toThrow(
      "Validation error",
    );
    expect(creating.repository.insert).not.toHaveBeenCalled();
  });

  it("validates the effective source and destination of partial updates", async () => {
    const saved = page({
      url: "/old",
      metadata: redirectMetadata("/new"),
    });
    const { service, repository } = writablePages([saved]);
    await expect(
      service.update({ id: "page", data: { variant: "redirect" } }),
    ).resolves.toMatchObject({
      variant: "redirect",
      metadata: redirectMetadata("/new"),
    });
    await expect(
      service.update({
        id: "page",
        data: { metadata: redirectMetadata("/old") },
      }),
    ).rejects.toThrow("Validation error");
    await expect(
      service.update({ id: "page", data: { url: "/new" } }),
    ).rejects.toThrow("Validation error");
    await expect(
      service.update({ id: "page", data: { url: null as any } }),
    ).rejects.toThrow("Validation error");
    await expect(
      service.update({ id: "page", data: { metadata: {} } }),
    ).rejects.toThrow("Validation error");
    expect(repository.updateFirstByField).toHaveBeenCalledTimes(1);
    expect(saved).toMatchObject({
      url: "/old",
      variant: "redirect",
      metadata: redirectMetadata("/new"),
    });
  });

  it("validates a replacement redirect without the same Page's former rule", async () => {
    const { service } = writablePages([
      page({
        url: "/old",
        variant: "redirect",
        metadata: redirectMetadata("/next"),
      }),
      page({
        id: "next",
        url: "/next",
        variant: "redirect",
        metadata: redirectMetadata("/new"),
      }),
    ]);
    await expect(
      service.update({
        id: "page",
        data: { url: "/new", metadata: redirectMetadata("/old") },
      }),
    ).resolves.toMatchObject({
      url: "/new",
      metadata: redirectMetadata("/old"),
    });
    await expect(service.redirectByUrl("/old")).resolves.toBeUndefined();
    await expect(service.redirectByUrl("/new")).resolves.toEqual({
      destination: "/old",
      status: 301,
    });
  });

  it("keeps inactive settings on ordinary saves and validates them only when activated", async () => {
    const { service, repository } = writablePages();
    const metadata = redirectMetadata("/new");
    await expect(
      service.create({ data: { url: "/old", variant: "redirect", metadata } }),
    ).resolves.toMatchObject({ variant: "redirect", metadata });
    jest.mocked(service.find).mockClear();
    repository.withRedirectWrite.mockClear();
    await expect(
      service.update({ id: "page", data: { variant: "hidden" } }),
    ).resolves.toMatchObject({ variant: "hidden", metadata });
    const inactiveMetadata = redirectMetadata("", 302);
    await expect(
      service.update({ id: "page", data: { metadata: inactiveMetadata } }),
    ).resolves.toMatchObject({ variant: "hidden", metadata: inactiveMetadata });
    await expect(
      service.create({
        data: {
          id: "inactive",
          url: "/inactive",
          variant: "default",
          metadata: inactiveMetadata,
        },
      }),
    ).resolves.toMatchObject({
      variant: "default",
      metadata: inactiveMetadata,
    });
    await expect(
      service.update({ id: "page", data: { title: "Hidden Page" } }),
    ).resolves.toMatchObject({
      title: "Hidden Page",
      metadata: inactiveMetadata,
    });
    expect(service.find).not.toHaveBeenCalled();
    expect(repository.withRedirectWrite).toHaveBeenCalledTimes(1);
    await expect(
      service.update({ id: "page", data: { variant: "redirect" } }),
    ).rejects.toThrow("Validation error");
  });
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
it.each(["hidden", "draft", "redirect"])(
  "returns 404 and omits %s Pages",
  async (variant) => {
    const service = create([page({ variant })]);
    await expect(service.findByUrl({ url: "/about" })).rejects.toThrow(
      "Not Found",
    );
    await expect(service.withUrls({ id: "page" })).rejects.toThrow("Not Found");
    expect(await paths(service)).toEqual([]);
    await expect(service.urls({ indexableOnly: true })).resolves.toEqual([]);
  },
);
it("includes static noindex shells for warming and excludes them from the sitemap", async () => {
  const service = create([page({ variant: "noindex", url: "/account" })]);
  expect(await paths(service)).toEqual([{ url: "/account" }]);
  expect(await service.urls({ indexableOnly: true })).toEqual([]);
});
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
it.each(["hidden", "draft", "noindex", "redirect"])(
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
it.each(["hidden", "draft", "noindex", "redirect"])(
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
  jest
    .mocked(service.routing.all)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue([{ id: "item", slug: "online" }]);
  await expect(service.urls()).rejects.toThrow("offline");
  await expect(paths(service)).resolves.toEqual([{ url: "/online" }]);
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

it.each(["hidden", "redirect"])(
  "does not let a generic mask override a static %s Page",
  async (variant) => {
    const service = create([
      page({ variant }),
      page({ id: "mask", url: "/[custom.items.slug]" }),
    ]);
    await expect(service.findByUrl({ url: "/about" })).rejects.toThrow(
      "Not Found",
    );
    expect(service.routing.find).not.toHaveBeenCalled();
  },
);

it.each(["hidden", "draft", "redirect"])(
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

it("keeps earlier hidden and noindex masks as indexing exclusions without enumerating their sources", async () => {
  const service = create([
    page({ id: "static", url: "/private/published" }),
    page({
      id: "noindex",
      variant: "noindex",
      url: "/private/[private.items.id]",
    }),
    page({
      id: "hidden",
      variant: "hidden",
      url: "/hidden/[private.items.id]",
    }),
    page({
      id: "draft",
      variant: "draft",
      url: "/draft/[private.items.id]",
    }),
    page({ id: "broad", url: "/[custom.groups.slug]/[custom.items.slug]" }),
  ]);
  jest.mocked(service.routing.enumerate).mockImplementation(async (name) => {
    if (name === "custom.groups") {
      return ["private", "hidden", "draft", "public"].map((slug) => ({
        id: slug,
        slug,
      }));
    }
    if (name === "custom.items") {
      return [
        { id: "first", slug: "published" },
        { id: "second", slug: "another" },
      ];
    }
    throw new Error("An excluded Page source is unavailable");
  });

  expect(await service.urls({ indexableOnly: true })).toEqual([
    { url: "/private/published", pageId: "static", variant: "default" },
    { url: "/public/published", pageId: "broad", variant: "default" },
    { url: "/public/another", pageId: "broad", variant: "default" },
  ]);
  expect(service.routing.enumerate).toHaveBeenCalledTimes(2);
});

it("rereads permission-scoped sources for each mask and each enumeration", async () => {
  const service = create([
    page({ id: "public", url: "/public/[custom.items.slug]" }),
    page({
      id: "account",
      url: "/account/[custom.items.slug]",
      variant: "noindex",
    }),
    page({ id: "detail", url: "/details/[custom.items.id]" }),
    page({ id: "news", url: "/news/[custom.items.:pagination:2]" }),
    page({ id: "archive", url: "/archive/[custom.items.:pagination:2]" }),
  ]);
  let slug = "first";
  let guestCanRead = true;
  jest
    .mocked(service.routing.enumerate)
    .mockImplementation(async (_name, column) => {
      if (column === "id") {
        return [{ id: "detail-only" }];
      }
      if (column === "slug") {
        if (!guestCanRead) {
          return [];
        }
        guestCanRead = false;
        return [{ id: "listed", slug }];
      }
      return [{ id: "a" }, { id: "b" }, { id: "c" }];
    });

  expect(await paths(service)).toEqual([
    { url: "/account/first" },
    { url: "/archive" },
    { url: "/archive/2" },
    { url: "/details/detail-only" },
    { url: "/news" },
    { url: "/news/2" },
  ]);
  expect(service.find).toHaveBeenCalledTimes(1);
  expect(service.findById).toHaveBeenCalledTimes(5);
  expect(service.routing.enumerate).toHaveBeenCalledTimes(5);

  slug = "next";
  guestCanRead = true;
  expect(await paths(service)).toEqual([
    { url: "/account/next" },
    { url: "/archive" },
    { url: "/archive/2" },
    { url: "/details/detail-only" },
    { url: "/news" },
    { url: "/news/2" },
  ]);
  expect(service.routing.enumerate).toHaveBeenCalledTimes(10);
});

it("keeps the public author enumeration independent from noindex profile routes", async () => {
  const service = create([
    page({ id: "author", url: "/authors/[social.profiles.id]" }),
    page({ id: "writer", url: "/writers/[social.profiles.id]" }),
    page({
      id: "account",
      variant: "noindex",
      url: "/account/[social.profiles.id]",
    }),
  ]);
  jest
    .mocked(service.routing.publicAuthorIds)
    .mockResolvedValueOnce(["author-id"])
    .mockResolvedValueOnce([]);
  jest
    .mocked(service.routing.enumerate)
    .mockResolvedValue([{ id: "profile-id" }]);

  expect(await paths(service)).toEqual([
    { url: "/account/profile-id" },
    { url: "/authors/author-id" },
  ]);
  expect(service.routing.publicAuthorIds).toHaveBeenCalledTimes(2);
  expect(service.routing.enumerate).toHaveBeenCalledTimes(1);
  expect(service.routing.enumerate).toHaveBeenCalledWith(
    "social.profiles",
    "id",
  );
});

it("uses the indexable Page masks for the IndexNow URL selection", async () => {
  const service = create([
    page({ id: "public", url: "/article" }),
    page({
      id: "noindex",
      variant: "noindex",
      url: "/account/[private.items.id]",
    }),
  ]);
  jest
    .mocked(service.routing.enumerate)
    .mockRejectedValue(new Error("offline"));

  const result = await service.indexing.execute({
    action: "pages",
    query: "",
    offset: 0,
  });
  expect(result).toMatchObject({
    urls: [
      expect.stringMatching(/\/en\/article$/),
      expect.stringMatching(/\/ru\/article$/),
    ],
    total: 2,
  });
  expect(service.routing.enumerate).not.toHaveBeenCalled();
});

it("expands exact public IDs supplied by the route source without a model allowlist", async () => {
  const service = create([page({ url: "/people/[custom.people.id]" })]);
  jest.mocked(service.routing.enumerate).mockResolvedValue([{ id: "public" }]);
  expect(await service.urls()).toEqual([
    { url: "/people/public", pageId: "page", variant: "default" },
  ]);
  expect(service.routing.enumerate).toHaveBeenCalledWith("custom.people", "id");
});

it("lists all configured languages without reading Markdown, even for an older saved Page", async () => {
  const service = create([
    page({
      url: "/details/[custom.items.slug]",
      metadata: { indexing: { requirePublicContent: true } },
    }),
  ]);
  jest
    .mocked(service.routing.enumerate)
    .mockResolvedValue([{ id: "one", slug: "available", variant: "default" }]);
  Object.defineProperty(service, "content", {
    get() {
      throw new Error("Markdown unavailable");
    },
  });
  const entries = await service.urls({ indexableOnly: true });
  expect(sitemapUrls(entries, ["en", "ru"], "https://example.test")).toEqual([
    "https://example.test/en/details/available",
    "https://example.test/ru/details/available",
  ]);
});

it("omits ambiguous slugs without a second guest read", async () => {
  const service = create([page({ url: "/details/[custom.items.slug]" })]);
  jest.mocked(service.routing.enumerate).mockResolvedValue([
    { id: "one", slug: "ambiguous", variant: "default" },
    { id: "two", slug: "ambiguous", variant: "hidden" },
    { id: "three", slug: "unique", variant: "default" },
    { id: "four", slug: "duplicate", variant: "default" },
    { id: "five", slug: "duplicate", variant: "default" },
  ]);
  expect(await paths(service)).toEqual([{ url: "/details/unique" }]);
  expect(service.routing.enumerate).toHaveBeenCalledTimes(1);
});

it("keeps a newly noindex Page out of the sitemap even when a broader mask matches", async () => {
  const service = create([
    page(),
    page({ id: "dynamic", url: "/[custom.items.slug]" }),
  ]);
  jest
    .mocked(service.findById)
    .mockResolvedValueOnce(page({ variant: "noindex" }) as any);
  jest
    .mocked(service.routing.enumerate)
    .mockResolvedValue([{ id: "1", slug: "about" }]);
  await expect(service.urls({ indexableOnly: true })).resolves.toEqual([]);
});

it("lists only primary Store services on the service Page while retaining ordinary product routes", async () => {
  const service = create([
    page({ id: "services", url: "/services/[ecommerce.products.slug]" }),
    page({ id: "catalog", url: "/shop/[ecommerce.products.slug]" }),
  ]);
  const names = [
    "host.pages-to-widgets",
    "host.widgets",
    "host.widgets-to-external-widgets",
    "rbac.widgets",
    "ecommerce.products",
    "ecommerce.stores",
    "ecommerce.stores-to-products",
  ];
  const routing = new RoutingService(
    names.map((name) => ({
      name,
      route: name,
      resource: { table: name, columns: ["id"], references: [] },
    })),
  );
  service.routing = routing;
  const records = ["open", "closed", "bundled", "digital"].map((id) => ({
    id,
    slug: id,
    kind: id === "digital" ? "digital" : "service",
    variant: "default",
  }));
  const find = jest
    .spyOn(routing, "find")
    .mockImplementation(async (name, params) => {
      switch (name) {
        case "ecommerce.products":
          return records;
        case "host.pages-to-widgets":
          return params?.filters?.and?.[0]?.value === "services"
            ? [{ id: "placement", widgetId: "host" }]
            : [{ id: "removed", widgetId: "unreadable" }];
        case "host.widgets":
          return (params?.filters?.and?.[0]?.value as string[])?.includes(
            "host",
          )
            ? [{ id: "host", variant: "default" }]
            : [];
        case "host.widgets-to-external-widgets":
          return [{ id: "external", externalWidgetId: "details" }];
        case "rbac.widgets":
          return [
            {
              id: "details",
              variant: "subject-ecommerce-module-service-detail-default",
            },
          ];
        case "ecommerce.stores":
          return [{ id: "store", variant: "primary" }];
        case "ecommerce.stores-to-products":
          return records.map(({ id }) => ({
            id,
            productId: id,
            storeId: "store",
            variant: "default",
            settings: {
              standalone: id !== "bundled",
              closedForNewOrders: id === "closed",
            },
          }));
        default:
          throw new Error("Unexpected route source");
      }
    });
  const result = await service.urls({ indexableOnly: true });
  expect(result.map(({ url }) => url).sort()).toEqual([
    "/services/open",
    "/shop/bundled",
    "/shop/closed",
    "/shop/digital",
    "/shop/open",
  ]);
  expect(
    find.mock.calls.filter(([name]) => name === "ecommerce.stores-to-products"),
  ).toHaveLength(1);
});
