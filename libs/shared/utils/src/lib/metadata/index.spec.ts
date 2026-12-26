import {
  entityMetadataSchema,
  metadataMaskSchema,
  metadataPathValue,
  metadataSchema,
  parseMetadataReference,
  renderMetadataTemplate,
} from "./index";

describe("editable metadata contracts", () => {
  it("resolves named localized masks and preserves literal text", async () => {
    await expect(
      renderMetadataTemplate("[blog.articles.title] — Example", {
        language: "ru",
        resolve: () => ({ ru: "Статья", en: "Article" }),
      }),
    ).resolves.toBe("Статья — Example");
  });
  it("leaves missing translations empty and preserves the other tokens and literals", async () => {
    await expect(
      renderMetadataTemplate(
        "[blog.articles.subtitle][blog.articles.title] | SPS",
        {
          language: "ru",
          resolve: (ref) =>
            ref.path[0] === "title" ? { ru: "Статья" } : { en: "Subtitle" },
        },
      ),
    ).resolves.toBe("Статья | SPS");
  });
  it("keeps an explicit relation chain", () => {
    expect(
      parseMetadataReference(
        "blog.articles>blog.articles-to-file-storage-module-files>file-storage.files.file",
      ),
    ).toEqual({
      source: "blog.articles",
      relations: ["blog.articles-to-file-storage-module-files"],
      target: "file-storage.files",
      path: ["file"],
    });
  });
  it.each([
    "[broken",
    "[blog.articles.title]]",
    "[blog.articles.__proto__]",
    "[blog.articles>file-storage.files.file]",
  ])("rejects malformed or unsafe mask %s", async (template) => {
    await expect(
      renderMetadataTemplate(template, {
        language: "en",
        resolve: () => "value",
      }),
    ).rejects.toThrow();
  });
  it("formats keywords as a list without duplicate words", async () => {
    await expect(
      renderMetadataTemplate("[host.pages.metadata.seo.keywords]", {
        language: "en",
        list: true,
        resolve: () => [" guide ", "guide", "property"],
      }),
    ).resolves.toBe("guide, property");
  });
  it.each([
    "[blog.articles.metadata.seo.title]",
    "[ecommerce.products.metadata.seo.description]",
    "[social.profiles.metadata.seo.keywords]",
    "[blog.articles>social.profiles-to-blog-module-articles>social.profiles.metadata.seo.title]",
    "[social.profiles.metadata.seoDisplay.title]",
  ])("rejects SEO masks outside Host Page: %s", async (template) => {
    expect(metadataMaskSchema.safeParse(template).success).toBe(false);
    await expect(
      renderMetadataTemplate(template, {
        language: "en",
        resolve: () => "Legacy SEO",
      }),
    ).rejects.toThrow("SEO metadata belongs to Host Page");
  });
  it("preserves arbitrary record metadata without assigning SEO semantics", () => {
    const value = {
      social: { image: "https://example.com/image.png" },
      seo: { legacy: "existing data" },
    };
    expect(metadataSchema.parse(value)).toEqual(value);
    expect(metadataSchema.safeParse(["not an object"]).success).toBe(false);
    expect(
      metadataSchema.safeParse(JSON.parse('{"__proto__":{"unsafe":true}}'))
        .success,
    ).toBe(false);
  });
  it("resolves general JSON metadata from a model", async () => {
    const product = {
      metadata: { social: { image: "https://example.com/image.png" } },
    };
    await expect(
      renderMetadataTemplate("[ecommerce.products.metadata.social.image]", {
        language: "en",
        resolve: ({ path }) => metadataPathValue(product, path, "en"),
      }),
    ).resolves.toBe("https://example.com/image.png");
  });
  it("only reads own JSON properties", () => {
    expect(
      metadataPathValue(Object.create({ title: "secret" }), ["title"], "en"),
    ).toBeUndefined();
  });
  it("preserves non-SEO JSON sections while validating localized SEO values", () => {
    const value = {
      seo: { keywords: { ru: ["статья"] } },
      attributes: { size: 24 },
    };
    expect(entityMetadataSchema.parse(value)).toEqual(value);
    expect(
      entityMetadataSchema.safeParse({ seo: { keywords: { en: "invalid" } } })
        .success,
    ).toBe(false);
    expect(
      entityMetadataSchema.safeParse({ seo: { title: { en: 1 } } }).success,
    ).toBe(false);
  });
  it("retains explicit search inheritance and localized social overrides", () => {
    const value = {
      seo: {
        openGraph: { title: { ru: null, en: "Social title" } },
        twitter: { description: { en: "Post description" } },
      },
    };
    expect(entityMetadataSchema.parse(value)).toEqual(value);
    expect(
      entityMetadataSchema.safeParse({ seo: { twitter: { title: { en: 2 } } } })
        .success,
    ).toBe(false);
  });
  it("rejects excessively large, deep or unsafe JSON", () => {
    expect(
      entityMetadataSchema.safeParse({ data: "x".repeat(65536) }).success,
    ).toBe(false);
    let deep: unknown = {};
    for (let i = 0; i < 12; i++) deep = { data: deep };
    expect(entityMetadataSchema.safeParse(deep).success).toBe(false);
    expect(
      entityMetadataSchema.safeParse(JSON.parse('{"__proto__":{"secret":1}}'))
        .success,
    ).toBe(false);
  });
});
