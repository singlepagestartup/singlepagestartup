import { Service as PageService } from "../index";
import { Service as SeoService } from "./index";
import type { IModel as IMetadata } from "@sps/host/models/metadata/sdk/model";
import { api as metadataApi } from "@sps/host/models/metadata/sdk/server";
import { api as pagesToMetadataApi } from "@sps/host/relations/pages-to-metadata/sdk/server";
import { api as pagesToFileStorageModuleFilesApi } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/server";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/server";
import type { IResolvedPage } from "@sps/host/models/page/sdk/model";
import { Service as RoutingService } from "@sps/host/models/page/backend/app/api/src/lib/service/singlepage/routing";
import { internationalization } from "@sps/shared-configuration";
jest.mock("@sps/host/models/metadata/sdk/server", () => ({
  api: { find: jest.fn() },
}));
jest.mock("@sps/host/relations/pages-to-metadata/sdk/server", () => ({
  api: { find: jest.fn() },
}));
jest.mock(
  "@sps/host/relations/pages-to-file-storage-module-files/sdk/server",
  () => ({
    api: { find: jest.fn() },
  }),
);
jest.mock("@sps/file-storage/models/file/sdk/server", () => ({
  api: { find: jest.fn() },
}));
jest.mock("@sps/shared-configuration", () => ({
  ...jest.requireActual("@sps/shared-configuration"),
  internationalization: {
    languages: [{ code: "ru" }, { code: "en" }, { code: "en-GB" }],
    defaultLanguage: { code: "ru" },
  },
}));
const page = (extra: object = {}) =>
  ({
    id: "page",
    variant: "default",
    url: "/about",
    language: "ru",
    title: "About",
    description: "Description",
    routeParams: {},
    ...extra,
  }) as IResolvedPage;
const metadataFixture = (overrides: Partial<IMetadata> = {}): IMetadata => ({
  id: "meta",
  variant: "default",
  title: "Page title",
  createdAt: new Date(0),
  updatedAt: new Date(0),
  description: null,
  keywords: null,
  author: null,
  viewport: null,
  opengraphImage: null,
  twitterImage: null,
  opengraphTitle: null,
  opengraphDescription: null,
  opengraphUrl: null,
  opengraphType: null,
  opengraphSiteName: null,
  opengraphLocale: null,
  twitterCard: null,
  twitterSite: null,
  twitterCreator: null,
  twitterTitle: null,
  twitterDescription: null,
  twitterUrl: null,
  twitterDomain: null,
  twitterAppCountry: null,
  ...overrides,
});
const pages = {
  findByUrl: jest.fn(),
  previewByUrl: jest.fn(),
};
let seo: SeoService;
let find: jest.Mock;
let all: jest.Mock;
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(pagesToFileStorageModuleFilesApi.find).mockResolvedValue([]);
  seo = new SeoService(pages);
  find = jest.fn(async () => []);
  all = jest.fn(async () => []);
  seo.routing = {
    resolve: RoutingService.prototype.resolve,
    usesPublicAuthorRoute: RoutingService.prototype.usesPublicAuthorRoute,
    publicAuthor: jest.fn(),
    find,
    findById: jest.fn(
      async (name, id) =>
        (
          await find(name, {
            filters: { and: [{ column: "id", method: "eq", value: id }] },
          })
        )[0],
    ),
    all,
    relation: () => ({
      source: "host.metadata",
      sourceKey: "metadataId",
      target: "file-storage.files",
      targetKey: "fileStorageModuleFileId",
    }),
  } as unknown as RoutingService;
  jest
    .mocked(pagesToMetadataApi.find)
    .mockResolvedValue([
      { id: "link", metadataId: "meta", variant: "default" },
    ] as any);
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      id: "meta",
      variant: "default",
      title: "[custom.items.name]",
      description: "[custom.items.summary]",
      keywords: "[host.pages.metadata.seo.keywords]",
      opengraphImage: "https://example.com/cover.webp",
    }),
  ]);
});
it("reads SEO from the permitted slug detail once per request and rechecks publication on the next", async () => {
  const source = {
    name: "custom.items",
    route: "/api/custom/items",
    resource: {
      table: "items",
      columns: ["id", "slug", "variant"],
      references: [],
    },
  };
  const id = "440a13f6-cebb-4b9d-9e2d-adfc3e4544ee";
  let variant = "default";
  let denied = false;
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname;
      if (path === source.route) {
        return Response.json({
          metadataOnly: true,
          data: [{ id, slug: "one" }],
        });
      }
      if (path !== source.route + "/" + id) {
        throw new Error("Unexpected route " + path);
      }
      if (denied) {
        return Response.json({ message: "denied" }, { status: 403 });
      }
      return Response.json({
        data: {
          id,
          slug: "one",
          variant,
          name: { ru: "Название" },
          summary: { ru: "Описание" },
        },
      });
    });
  try {
    const owner = Object.create(PageService.prototype) as PageService;
    const template = page({ url: "/portfolio/[custom.items.slug]" });
    owner.find = jest.fn().mockResolvedValue([template]);
    owner.routing = new RoutingService([source]);
    const reader = new SeoService(owner);
    reader.routing = owner.routing;
    jest.mocked(metadataApi.find).mockResolvedValue([
      metadataFixture({
        title: "[custom.items.name]",
        description: "[custom.items.summary]",
        opengraphImage: "https://example.com/image.jpg",
      }),
    ]);
    const url = "/ru/portfolio/one";
    const title = "Название";
    const description = "Описание";
    const result = await reader.resolve(url);
    expect(result.metadata).toMatchObject({
      title,
      description,
      openGraph: { title, description },
      twitter: { title, description },
    });
    expect(result.structuredData[0]).toMatchObject({
      name: title,
      description,
    });
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.page).toEqual({
      ...template,
      routeParams: { "custom.items.slug": "one" },
    });
    for (const state of ["hidden", "draft"]) {
      variant = state;
      await expect(reader.resolve(url)).rejects.toThrow("Not Found");
    }
    variant = "default";
    denied = true;
    await expect(reader.resolve(url)).rejects.toThrow("Not Found");
    denied = false;
    await expect(reader.resolve(url)).resolves.toMatchObject({
      metadata: { title },
    });
  } finally {
    request.mockRestore();
  }
});

it("uses ordinary model fields and Page SEO masks without inferring entity SEO", async () => {
  find.mockResolvedValue([
    {
      id: "item",
      slug: "one",
      name: { ru: "Название" },
      summary: { ru: "Описание" },
      metadata: {
        seo: {
          title: { ru: "Unused automatic override" },
          keywords: { ru: ["unused", "entity"] },
        },
      },
    },
  ]);
  const result = await seo.generate({
    url: "/ru/portfolio/one",
    page: page({
      url: "/portfolio/[custom.items.slug]",
      routeParams: { "custom.items.slug": "one" },
      metadata: { seo: { keywords: { ru: ["one", "two"] } } },
    }),
  });
  expect(result.metadata.title).toBe("Название");
  expect(result.metadata.description).toBe("Описание");
  expect(result.metadata.keywords).toEqual(["one", "two"]);
  expect(result.structuredData[0]["@type"]).toBe("WebPage");
});

it.each([null, {}, { en: "English only" }, { ru: "  " }, { ru: "<p></p>" }])(
  "leaves an article's empty subtitle blank across search and social previews (%j)",
  async (subtitle) => {
    find.mockResolvedValue([
      { id: "article", title: { ru: "Статья" }, subtitle },
    ]);
    jest.mocked(metadataApi.find).mockResolvedValue([
      metadataFixture({
        title: "[blog.articles.title]",
        description: "[blog.articles.subtitle]",
        opengraphDescription: "[blog.articles.subtitle]",
        twitterDescription: "[blog.articles.subtitle]",
        opengraphImage: "https://example.com/image.jpg",
      }),
    ]);
    const result = await seo.generate({
      url: "/ru/blog/article",
      page: page({
        url: "/blog/[blog.articles.slug]",
        routeParams: { "blog.articles.slug": "article" },
        metadata: { seo: { description: { ru: "Описание страницы" } } },
      }),
    });
    expect(result.metadata).toMatchObject({
      title: "Статья",
      description: "",
      openGraph: { description: "" },
      twitter: { description: "" },
    });
    expect(result.structuredData[0]).not.toHaveProperty("description");
    expect(result.diagnostics).toEqual([]);
  },
);

it("uses the article's localized search text in the blog and social masks without changing the card subtitle", async () => {
  find.mockResolvedValue([
    {
      id: "article",
      title: { ru: "Статья" },
      subtitle: { ru: "Карточка" },
      metadata: {
        seo: {
          title: { ru: "Поиск" },
          description: { ru: "Описание", en: "English" },
        },
      },
    },
  ]);
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      title: "[blog.articles.title] — Блог",
      description: "[blog.articles.subtitle]",
      opengraphDescription: "[blog.articles.subtitle]",
      twitterDescription: "[blog.articles.subtitle]",
      opengraphImage: "https://example.com/image.jpg",
    }),
  ]);
  const result = await seo.generate({
    url: "/ru/blog/article",
    page: page({
      url: "/blog/[blog.articles.slug]",
      routeParams: { "blog.articles.slug": "article" },
    }),
  });
  expect(result.metadata).toMatchObject({
    title: "Поиск — Блог",
    description: "Описание",
    openGraph: { description: "Описание" },
    twitter: { description: "Описание" },
  });
});

it.each([
  {
    ru: "",
    expectedTitle: "English search title",
    expectedDescription: "English search description",
  },
  { ru: "Заголовок", expectedTitle: "Заголовок", expectedDescription: "" },
  {
    ru: "",
    noOverride: true,
    expectedTitle: "English heading",
    expectedDescription: "English subtitle",
  },
])(
  "renders article metadata in the reader's language using '$expectedTitle'",
  async ({ ru, noOverride, expectedTitle, expectedDescription }) => {
    find.mockResolvedValue([
      {
        id: "article",
        title: { ru, en: "English heading" },
        subtitle: { en: "English subtitle" },
        metadata: noOverride
          ? {}
          : {
              seo: {
                title: { en: "English search title" },
                description: { en: "English search description" },
              },
            },
      },
    ]);
    jest.mocked(metadataApi.find).mockResolvedValue([
      metadataFixture({
        title: "[blog.articles.title] — Блог",
        description: "[blog.articles.subtitle]",
        opengraphTitle: "[blog.articles.title]",
        opengraphDescription: "[blog.articles.subtitle]",
        twitterTitle: "[blog.articles.title]",
        twitterDescription: "[blog.articles.subtitle]",
        opengraphImage: "https://example.com/image.jpg",
      }),
    ]);
    const result = await seo.generate({
      url: "/ru/blog/article",
      page: page({
        url: "/blog/[blog.articles.slug]",
        routeParams: { "blog.articles.slug": "article" },
      }),
    });
    const social = { title: expectedTitle, description: expectedDescription };
    expect(result.metadata).toMatchObject({
      title: expectedTitle + " — Блог",
      description: expectedDescription,
      openGraph: social,
      twitter: social,
    });
  },
);

it("keeps a missing linked field empty even when the page has its own title", async () => {
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      title:
        "[host.metadata>host.metadata-to-file-storage-module-files>file-storage.files.title]",
      opengraphImage: "https://example.com/image.jpg",
    }),
  ]);
  const result = await seo.generate({ url: "/about", page: page() });
  expect(result.metadata.title).toBe("");
  expect(result.diagnostics).toEqual([]);
});

it("falls back to Page metadata when an old template refers to model SEO", async () => {
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      id: "meta",
      variant: "default",
      title: "[blog.articles.metadata.seo.title]",
      description: "[blog.articles.metadata.seo.description]",
    }),
  ]);
  const result = await seo.generate({
    url: "/en/blog/article",
    page: page({
      url: "/blog/[blog.articles.slug]",
      routeParams: { "blog.articles.slug": "article" },
      metadata: {
        seo: {
          title: { en: "Page title" },
          description: { en: "Page description" },
        },
      },
    }),
  });
  expect(result.metadata.title).toBe("Page title");
  expect(result.metadata.description).toBe("Page description");
  expect(result.diagnostics).toContain("SEO metadata belongs to Host Page");
});
it("resolves public author name, description, and avatar without raw Profile or relation reads", async () => {
  const id = "61ed455d-8cce-458f-9992-a12e1fcb449a";
  const avatarMask =
    "[social.profiles>social.profiles-to-file-storage-module-files>file-storage.files.file]";
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      id: "meta",
      title: "[social.profiles.title]",
      description: "[social.profiles.description]",
      opengraphImage: avatarMask,
      twitterImage: avatarMask,
    }),
  ]);
  jest.mocked(seo.routing.publicAuthor).mockResolvedValue({
    id,
    title: { en: "Author name" },
    description: { ru: "Об авторе" },
    avatar: {
      id: "avatar",
      file: "https://example.com/av.webp",
      mimeType: "image/webp",
      extension: "webp",
      title: {},
      alt: {},
      width: 400,
      height: 200,
    },
    subtitle: {},
    articleCount: 0,
    productCount: 0,
    articles: [],
    products: [],
  });

  const result = await seo.generate({
    url: `/ru/writers/${id}`,
    page: page({
      url: "/writers/[social.profiles.id]",
      routeParams: { "social.profiles.id": id },
    }),
  });
  expect(result.metadata.title).toBe("");
  expect(result.metadata.description).toBe("Об авторе");
  expect(result.metadata.openGraph?.images).toEqual([
    { url: "https://example.com/av.webp", width: 400, height: 200 },
  ]);
  expect(result.metadata.twitter?.images).toEqual(
    result.metadata.openGraph?.images,
  );
  expect(seo.routing.publicAuthor).toHaveBeenCalledTimes(1);
  expect(seo.routing.publicAuthor).toHaveBeenCalledWith(id);
  const english = await seo.generate({
    url: `/en/writers/${id}`,
    page: page({
      url: "/writers/[social.profiles.id]",
      routeParams: { "social.profiles.id": id },
    }),
  });
  expect(english.metadata.title).toBe("Author name");
  expect(english.metadata.description).toBe("");
  expect(find).not.toHaveBeenCalled();
  expect(all).not.toHaveBeenCalled();
});
it("links every configured locale on a concrete dynamic URL without reading the bound record for SEO", async () => {
  const encoded = "%D1%82%D0%B5%D1%81%D1%82%2Fdetail";
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      id: "meta",
      variant: "default",
      title: "Literal page",
      description: "Owner's text",
      opengraphImage: "https://example.com/cover.webp",
    }),
  ]);
  const result = await seo.generate({
    url: `/en/blog/${encoded}?utm_source=test`,
    page: page({
      url: "/blog/[blog.articles.slug]",
      routeParams: { "blog.articles.slug": encoded },
    }),
  });
  expect(result.metadata.title).toBe("Literal page");
  expect(result.metadata.alternates?.canonical).toMatch(`/en/blog/${encoded}`);
  expect(result.metadata.alternates?.languages).toEqual({
    en: result.metadata.alternates?.canonical,
    ru: expect.stringMatching(new RegExp(`/ru/blog/${encoded}$`)),
    "en-GB": expect.stringMatching(new RegExp(`/en-GB/blog/${encoded}$`)),
  });
  expect(find).not.toHaveBeenCalled();
});
it("uses Page visibility even when old metadata requested a guest body check", async () => {
  const configured = page({
    metadata: { indexing: { requirePublicContent: true } },
  });
  const result = await seo.generate({ url: "/ru/about", page: configured });
  expect(result.metadata.robots).toEqual({ index: true, follow: true });
  expect(result.metadata.alternates?.languages).toEqual({
    en: expect.stringMatching(/\/en\/about$/),
    ru: result.metadata.alternates?.canonical,
    "en-GB": expect.stringMatching(/\/en-GB\/about$/),
  });
});
it("respects a noindex record under an otherwise public Page mask", async () => {
  pages.findByUrl.mockImplementation(async (_props, records) => {
    records.set("custom.items.slug", {
      id: "resolved-id",
      slug: "item",
      variant: "noindex",
    });
    return page({
      url: "/details/[custom.items.slug]",
      routeParams: { "custom.items.slug": "item" },
    });
  });
  const result = await seo.resolve("/en/details/item");
  expect(result.metadata.robots).toEqual({ index: false, follow: true });
  expect(result.metadata.alternates?.languages).toBeUndefined();
  expect(result.structuredData).toEqual([]);
});
it("keeps noindex Page available while excluding structured data", async () => {
  const result = await seo.generate({
    url: "/account",
    page: page({ variant: "noindex" }),
  });
  expect(result.metadata.robots?.index).toBe(false);
  expect(result.metadata.alternates?.languages).toBeUndefined();
  expect(result.structuredData).toEqual([]);
});
it.each(["hidden", "draft"])("rejects %s Page", async (variant) => {
  await expect(
    seo.generate({ url: "/about", page: page({ variant }) }),
  ).rejects.toThrow("Not Found");
});
it("retains Page fallback if Metadata is absent", async () => {
  jest.mocked(pagesToMetadataApi.find).mockResolvedValue([]);
  jest.mocked(metadataApi.find).mockResolvedValue([]);
  const result = await seo.generate({
    url: "/about",
    page: page({ title: "О нас", description: "О компании" }),
  });
  expect(result.metadata.title).toBe("О нас");
  expect(result.metadata.description).toBe("О компании");
});

it("uses the current locale's Page SEO without a template and preserves social inheritance", async () => {
  jest.mocked(pagesToMetadataApi.find).mockResolvedValue([]);
  jest.mocked(metadataApi.find).mockResolvedValue([]);
  const result = await seo.generate({
    url: "/en/about",
    page: page({
      title: "About",
      metadata: {
        seo: {
          title: { en: "Our story", ru: "О нас" },
          description: { en: "A brief account" },
          keywords: { en: ["history", "company"] },
          openGraph: { title: { en: "Our company" } },
          twitter: { title: { en: null }, description: { en: "Short post" } },
        },
      },
    }),
  });
  expect(result.metadata).toMatchObject({
    title: "Our story",
    description: "A brief account",
    keywords: ["history", "company"],
    openGraph: { title: "Our company", description: "A brief account" },
    twitter: { title: "Our story", description: "Short post" },
  });
  expect(result).not.toHaveProperty("sources");
});

it("retains selected template values except for explicitly inherited or overridden social fields", async () => {
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      title: "Search template",
      description: "Search description",
      opengraphTitle: "Social template",
      opengraphDescription: "Social description",
      twitterTitle: "X template",
      twitterDescription: "X description",
    }),
  ]);
  const result = await seo.generate({
    url: "/en/about",
    page: page({
      metadata: {
        seo: {
          title: { en: "Local title" },
          openGraph: { title: { en: null } },
          twitter: { description: { en: "Local X description" } },
        },
      },
    }),
  });
  expect(result.metadata).toMatchObject({
    title: "Search template",
    openGraph: { title: "Search template", description: "Social description" },
    twitter: { title: "X template", description: "Local X description" },
  });
});

it("selects the first readable public image from ordered Page cover links for both networks", async () => {
  jest.mocked(pagesToFileStorageModuleFilesApi.find).mockResolvedValue(
    ["denied", "private", "document", "cover", "later"].map(
      (id, orderIndex) => ({
        id: `link-${id}`,
        fileStorageModuleFileId: id,
        pageId: "page",
        orderIndex,
        variant: "cover",
      }),
    ) as any,
  );
  jest
    .mocked(fileStorageModuleFileApi.find)
    .mockImplementation(async (props) => {
      const id = props?.params?.filters?.and?.[0]?.value;
      if (id === "denied") {
        throw Object.assign(new Error("Denied"), { status: 403 });
      }
      return [
        {
          id,
          file: `/${id}.webp`,
          mimeType: id === "document" ? "application/pdf" : "image/webp",
          privateDigest: id === "private" ? "checksum" : null,
          alt: { en: "Page cover" },
          width: 1200,
          height: 630,
        },
      ] as any;
    });
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      opengraphImage: "https://example.com/metadata.webp",
      twitterImage: "https://example.com/x.webp",
    }),
  ]);
  const result = await seo.generate({ url: "/en/about", page: page() });
  const image = {
    url: expect.stringMatching(/\/public\/cover\.webp$/),
    alt: "Page cover",
    width: 1200,
    height: 630,
  };
  expect(result.metadata.openGraph?.images).toEqual([image]);
  expect(result.metadata.twitter?.images).toEqual([image]);
  expect(result.structuredData[0].image).toBe(
    result.metadata.openGraph?.images?.[0].url,
  );
  expect(pagesToFileStorageModuleFilesApi.find).toHaveBeenCalledWith(
    expect.objectContaining({
      options: expect.objectContaining({ credentials: "omit" }),
      params: {
        filters: {
          and: [
            { column: "pageId", method: "eq", value: "page" },
            { column: "variant", method: "eq", value: "cover" },
          ],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    }),
  );
  expect(fileStorageModuleFileApi.find).toHaveBeenCalledTimes(4);
  jest.mocked(pagesToMetadataApi.find).mockResolvedValue([]);
  jest.mocked(metadataApi.find).mockResolvedValue([]);
  const withoutTemplate = await seo.generate({
    url: "/en/about",
    page: page(),
  });
  expect(withoutTemplate.metadata.openGraph?.images).toEqual([image]);
  expect(withoutTemplate.metadata.twitter?.images).toEqual([image]);
});

it("falls back to the existing social images when no Page cover is readable", async () => {
  jest
    .mocked(pagesToFileStorageModuleFilesApi.find)
    .mockResolvedValue([
      { id: "cover-link", fileStorageModuleFileId: "missing" } as any,
    ]);
  jest.mocked(fileStorageModuleFileApi.find).mockResolvedValue([]);
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      opengraphImage: "https://example.com/metadata.webp",
      twitterImage: "https://example.com/x.webp",
    }),
  ]);
  const result = await seo.generate({ url: "/en/about", page: page() });
  expect(result.metadata.openGraph?.images?.[0].url).toBe(
    "https://example.com/metadata.webp",
  );
  expect(result.metadata.twitter?.images?.[0].url).toBe(
    "https://example.com/x.webp",
  );
});

it.each([401, 403])(
  "falls back when guest access to Page cover links is denied (%s)",
  async (status) => {
    jest
      .mocked(pagesToFileStorageModuleFilesApi.find)
      .mockRejectedValue(Object.assign(new Error("Denied"), { status }));
    const result = await seo.generate({ url: "/en/about", page: page() });
    expect(result.metadata.openGraph?.images?.[0].url).toBe(
      "https://example.com/cover.webp",
    );
    expect(fileStorageModuleFileApi.find).not.toHaveBeenCalled();
  },
);

it("propagates an unavailable Page cover service instead of treating it as empty", async () => {
  jest
    .mocked(pagesToFileStorageModuleFilesApi.find)
    .mockRejectedValue(Object.assign(new Error("Offline"), { status: 503 }));
  await expect(
    seo.generate({ url: "/en/about", page: page() }),
  ).rejects.toThrow("Offline");
});

it("previews unsaved Page policy and gives the authenticated editor source details for the concrete URL", async () => {
  const id = "440a13f6-cebb-4b9d-9e2d-adfc3e4544ee";
  const saved = page({
    id,
    variant: "hidden",
    url: "/news/[custom.items.slug]",
  });
  const owner = Object.create(PageService.prototype) as PageService;
  owner.find = jest.fn().mockResolvedValue([saved]);
  owner.routing = seo.routing;
  const reader = new SeoService(owner);
  reader.routing = owner.routing;
  jest
    .mocked(metadataApi.find)
    .mockResolvedValue([
      metadataFixture({ title: "Template", description: null }),
    ]);
  jest
    .mocked(pagesToFileStorageModuleFilesApi.find)
    .mockResolvedValue([
      { id: "link", fileStorageModuleFileId: "cover" } as any,
    ]);
  jest.mocked(fileStorageModuleFileApi.find).mockResolvedValue([
    {
      id: "cover",
      file: "/cover.webp",
      mimeType: "image/webp",
    },
  ] as any);
  const result = await reader.preview({
    url: "/en/news/project",
    page: {
      id,
      metadata: { seo: { description: { en: "Local unsaved" } } },
      variant: "noindex",
    },
  });
  expect(result.metadata).toMatchObject({
    title: "Template",
    description: "Local unsaved",
    robots: { index: false },
    alternates: { canonical: expect.stringMatching(/\/en\/news\/project$/) },
  });
  expect(result.sources).toMatchObject({
    metadata: { id: "meta", title: "Template" },
    title: "metadata",
    description: "page-seo",
    cover: { kind: "page", fileId: "cover", relationId: "link" },
    twitterCover: { kind: "page", fileId: "cover" },
  });
  await expect(
    reader.preview({
      url: "/en/news/project",
      page: { id: "other-page" },
    }),
  ).rejects.toThrow("Not Found");
  await expect(reader.resolve("/en/news/project")).rejects.toThrow("Not Found");
  await expect(
    reader.preview({
      url: "/en/news/project",
      metadata: {},
    }),
  ).rejects.toThrow("Not Found");
  expect(saved.variant).toBe("hidden");
});

it.each(["hidden", "draft", "noindex"])(
  "previews a saved %s Page as indexable only when the future public route is available",
  async (variant) => {
    const id = "440a13f6-cebb-4b9d-9e2d-adfc3e4544ee";
    const saved = page({
      id,
      variant,
      url: "/news/[custom.items.slug]",
    });
    const owner = Object.create(PageService.prototype) as PageService;
    owner.find = jest.fn().mockResolvedValue([saved]);
    owner.routing = seo.routing;
    const reader = new SeoService(owner);
    reader.routing = owner.routing;
    find.mockImplementation(async (_name, params) => {
      return params?.filters?.and?.[0]?.value === "project"
        ? [{ id: "item", name: { en: "Project" }, variant: "default" }]
        : [];
    });
    const result = await reader.preview({
      url: "/en/news/project",
      page: { id, variant: "default" },
    });
    expect(result.metadata).toMatchObject({
      title: "Project",
      robots: { index: true },
    });
    await expect(
      reader.preview({
        url: "/en/news/missing",
        page: { id, variant: "default" },
      }),
    ).rejects.toThrow("Not Found");
    expect(saved.variant).toBe(variant);
  },
);
it("resolves explicit Page-local masks and preserves linked Metadata precedence", async () => {
  const localizedPage = page({
    title: "[host.pages.metadata.seo.title]",
    description: "[host.pages.metadata.seo.description]",
    metadata: {
      seo: {
        title: { en: "Orders", ru: "Заказы" },
        description: { en: "Your orders", ru: "Ваши заказы" },
      },
    },
  });
  jest.mocked(pagesToMetadataApi.find).mockResolvedValue([]);
  jest.mocked(metadataApi.find).mockResolvedValue([]);
  const result = await seo.generate({ page: localizedPage, url: "/ru/orders" });
  expect(result.metadata.title).toBe("Заказы");
  expect(result.metadata.description).toBe("Ваши заказы");

  jest
    .mocked(pagesToMetadataApi.find)
    .mockResolvedValue([{ metadataId: "meta" }] as any);
  jest
    .mocked(metadataApi.find)
    .mockResolvedValue([metadataFixture({ title: "Purchases" })]);
  const override = await seo.generate({
    page: localizedPage,
    url: "/en/orders",
  });
  expect(override.metadata.title).toBe("Purchases");
  expect(override.metadata.description).toBe("Your orders");
});
it("uses primary Metadata when the Page has no meaningful text", async () => {
  jest.mocked(pagesToMetadataApi.find).mockResolvedValue([]);
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      id: "primary",
      variant: "primary",
      title: "Site fallback",
      opengraphImage: "https://example.com/a.webp",
    }),
  ]);
  const result = await seo.generate({
    url: "/",
    page: page({ title: "Page" }),
  });
  expect(result.metadata.title).toBe("Site fallback");
});
it("keeps mask diagnostics separate from the Page publication decision", async () => {
  const result = await seo.generate({ url: "/about", page: page() });
  expect(result.metadata.title).toBe("About");
  expect(result.metadata.robots?.index).toBe(true);
  expect(
    result.diagnostics?.some((message) => message.includes("No route context")),
  ).toBe(true);
});
it.each([false, true])(
  "localizes an existing Metadata cover (with masks: %s)",
  async (withMasks) => {
    const mask =
      "[host.metadata>host.metadata-to-file-storage-module-files>file-storage.files.file]";
    jest.mocked(metadataApi.find).mockResolvedValue([
      metadataFixture({
        id: "meta",
        title: "Page title",
        ...(withMasks ? { opengraphImage: mask, twitterImage: mask } : {}),
      }),
    ]);
    all.mockResolvedValue([
      { id: "link", metadataId: "meta", fileStorageModuleFileId: "file" },
    ]);
    find.mockResolvedValue([
      {
        id: "file",
        file: "/image.webp",
        mimeType: "image/webp",
        width: 1200,
        height: 630,
        alt: { en: "Library cover", ru: "Обложка библиотеки", "en-GB": "" },
      },
    ]);
    const english = await seo.generate({ url: "/en/about", page: page() });
    const russian = await seo.generate({ url: "/ru/about", page: page() });
    const decorative = await seo.generate({
      url: "/en-GB/about",
      page: page(),
    });
    expect(english.metadata.openGraph?.images?.[0]).toMatchObject({
      width: 1200,
      height: 630,
      alt: "Library cover",
    });
    expect(russian.metadata.openGraph?.images?.[0]?.alt).toBe(
      "Обложка библиотеки",
    );
    expect(decorative.metadata.openGraph?.images?.[0]?.alt).toBe("");
    expect(english.metadata.twitter?.images).toEqual(
      english.metadata.openGraph?.images,
    );
    expect(decorative.metadata.twitter?.images?.[0]?.alt).toBe("");
    expect(find).toHaveBeenCalledTimes(3);
  },
);
it("previews current unsaved Metadata for the selected Page without changing publication", async () => {
  jest.mocked(pages.findByUrl).mockResolvedValue(page({ variant: "noindex" }));
  const result = await seo.preview({
    url: "/ru/account",
    metadata: {
      title: "Unsaved title",
      opengraphImage: "https://example.com/a.webp",
    },
  });
  expect(result.metadata.title).toBe("Unsaved title");
  expect(result.metadata.robots?.index).toBe(false);
});
it("does not infer visibility from Metadata, association or File presentation variants", async () => {
  jest
    .mocked(pagesToMetadataApi.find)
    .mockResolvedValue([
      { id: "link", metadataId: "meta", variant: "hidden" },
    ] as any);
  jest
    .mocked(metadataApi.find)
    .mockResolvedValue([
      metadataFixture({ variant: "hidden", title: "Selected Metadata" }),
    ]);
  all.mockResolvedValue([
    {
      id: "cover-link",
      metadataId: "meta",
      fileStorageModuleFileId: "cover",
      variant: "hidden",
    },
  ]);
  find.mockResolvedValue([
    {
      id: "cover",
      file: "/cover.webp",
      mimeType: "image/webp",
      variant: "hidden",
    },
  ]);
  const result = await seo.generate({ url: "/about", page: page() });
  expect(result.metadata.title).toBe("Selected Metadata");
  expect(result.metadata.openGraph?.images?.[0]?.url).toMatch(
    /\/public\/cover.webp$/,
  );
  expect(result.metadata.robots?.index).toBe(true);
});
it("preserves pagination and localized concrete URLs", async () => {
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      id: "meta",
      title: "Новости",
      description: "Статьи",
      opengraphImage: "https://example.com/a.webp",
    }),
  ]);
  const result = await seo.generate({
    url: "/ru/news/2?utm_source=test",
    page: page({ routeParams: { "custom.posts.:pagination:10": "2" } }),
  });
  expect(result.metadata.title).toBe("Новости — Страница 2");
  expect(result.metadata.alternates?.canonical).toMatch(/\/ru\/news\/2$/);
  expect(result.metadata.alternates?.languages).toEqual({
    en: expect.stringMatching(/\/en\/news\/2$/),
    ru: result.metadata.alternates?.canonical,
    "en-GB": expect.stringMatching(/\/en-GB\/news\/2$/),
  });
});
it("propagates source outages instead of caching fallback output", async () => {
  find.mockRejectedValue(new Error("offline"));
  await expect(
    seo.generate({
      url: "/one",
      page: page({ routeParams: { "custom.items.slug": "one" } }),
    }),
  ).rejects.toThrow("offline");
});
it("preserves an already resolved path identical to its language", async () => {
  jest.mocked(pages.findByUrl).mockResolvedValue(page({ url: "/ru" }));
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      id: "meta",
      title: "Russian department",
      opengraphImage: "https://example.com/a.webp",
    }),
  ]);
  expect((await seo.resolve("/ru/ru")).metadata.alternates?.canonical).toMatch(
    /\/ru\/ru$/,
  );
});

it("resolves its Page through the owning service before reading related Metadata", async () => {
  pages.findByUrl.mockResolvedValue(page());
  await seo.resolve("/ru/about");
  expect(pages.findByUrl.mock.calls[0][0]).toEqual({ url: "/about" });
  expect(pagesToMetadataApi.find).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: { and: [{ column: "pageId", method: "eq", value: "page" }] },
      }),
    }),
  );
  expect(metadataApi.find).toHaveBeenCalledWith(
    expect.objectContaining({
      params: {
        filters: { and: [{ column: "id", method: "eq", value: "meta" }] },
      },
    }),
  );
});

it("uses one Page for Russian, English and default-language SEO", async () => {
  const shared = page({
    metadata: {
      seo: {
        title: { ru: "О фреймворке", en: "About the framework" },
        description: { ru: "Веб-разработка", en: "Web development" },
      },
    },
  });
  pages.findByUrl.mockResolvedValue(shared);
  jest.mocked(metadataApi.find).mockResolvedValue([
    metadataFixture({
      id: "meta",
      title: "[host.pages.metadata.seo.title]",
      description: "[host.pages.metadata.seo.description]",
    }),
  ]);
  const implicit = await seo.resolve("/about");
  const russian = await seo.resolve("/ru/about");
  const english = await seo.resolve("/en/about");
  expect([implicit.page.id, russian.page.id, english.page.id]).toEqual([
    "page",
    "page",
    "page",
  ]);
  expect(implicit.metadata.title).toBe("О фреймворке");
  expect(russian.metadata.title).toBe("О фреймворке");
  expect(english.metadata.title).toBe("About the framework");
  expect(english.metadata.description).toBe("Web development");
  expect(english.metadata.alternates?.canonical).toMatch(/\/en\/about$/);
  const languages = english.metadata.alternates?.languages;
  expect(languages).toEqual({
    en: english.metadata.alternates?.canonical,
    ru: russian.metadata.alternates?.canonical,
    "en-GB": expect.stringMatching(/\/en-GB\/about$/),
  });
  expect(implicit.metadata.alternates?.languages).toEqual(languages);
  expect(russian.metadata.alternates?.languages).toEqual(languages);
  const british = await seo.resolve("/en-GB/about");
  expect(british.metadata.alternates?.canonical).toBe(languages?.["en-GB"]);
  expect(british.metadata.alternates?.languages).toEqual(languages);
  expect(
    pages.findByUrl.mock.calls.every(
      ([props]) => JSON.stringify(props) === '{"url":"/about"}',
    ),
  ).toBe(true);
});

it("links the home canonicals without localized Page or Metadata fields", async () => {
  pages.findByUrl.mockResolvedValue(page({ url: "/", title: "Framework" }));
  jest.mocked(pagesToMetadataApi.find).mockResolvedValue([]);
  jest.mocked(metadataApi.find).mockResolvedValue([]);
  const russian = await seo.resolve("/ru");
  const english = await seo.resolve("/en");
  expect(english.metadata.alternates?.canonical).toMatch(/\/en$/);
  expect(russian.metadata.alternates?.languages).toEqual({
    en: english.metadata.alternates?.canonical,
    ru: russian.metadata.alternates?.canonical,
    "en-GB": expect.stringMatching(/\/en-GB$/),
  });
  expect(english.metadata.alternates?.languages).toEqual(
    russian.metadata.alternates?.languages,
  );
});

it("uses a self-reference when there is one configured language", async () => {
  const languages = jest.replaceProperty(internationalization, "languages", [
    { code: "ru", title: "Russian" },
  ]);
  try {
    const result = await seo.generate({ url: "/ru/about", page: page() });
    expect(result.metadata.alternates?.canonical).toMatch(/\/ru\/about$/);
    expect(result.metadata.alternates?.languages).toEqual({
      ru: result.metadata.alternates?.canonical,
    });
  } finally {
    languages.restore();
  }
});

it("keeps the canonical alone in an indexable Page's draft preview", async () => {
  pages.findByUrl.mockResolvedValue(page());
  const { metadata } = await seo.preview({
    url: "/en/about",
    metadata: { title: "Unsaved title" },
  });
  expect(metadata.alternates).toEqual({
    canonical: expect.stringMatching(/\/en\/about$/),
  });
});

it.each([
  ["qualifying service", "service", ["one"], true],
  ["unavailable service", "service", [], false],
  ["digital item on the service Page", "digital", ["one"], false],
  ["digital item in the catalog", "digital", undefined, true],
] as const)(
  "applies route visibility to a %s",
  async (_label, kind, available, index) => {
    seo.routing.serviceProductIds = jest
      .fn()
      .mockResolvedValue(available ? new Set(available) : undefined);
    pages.findByUrl.mockImplementation(async (_props, records) => {
      records.set("ecommerce.products.slug", {
        id: "one",
        variant: "default",
        kind,
        slug: "example",
      });
      return page({
        url: "/details/[ecommerce.products.slug]",
        routeParams: { "ecommerce.products.slug": "example" },
      });
    });
    const result = await seo.resolve("/en/details/example");
    expect(result.metadata.robots).toEqual({ index, follow: true });
    expect(Boolean(result.metadata.alternates?.languages)).toBe(index);
  },
);
