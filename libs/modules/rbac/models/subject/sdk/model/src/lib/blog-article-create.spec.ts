import {
  authorArticleCreateSchema,
  articleUpdateSchema,
  publicationWidgetSchema,
  publicationProductsSchema,
  publicationWidgetUpdateSchema,
  publicationProductLimit,
} from "./blog-publications";
import {
  articleCreateSchema,
  parseArticleCreateInput,
} from "./blog-article-create";

const document = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
const input = () => ({
  requestId: "61ed455d-8cce-458f-9992-a12e1fcb449a",
  title: { en: " SDK boundaries " },
  subtitle: { en: document("A short summary") },
  description: { en: document("A complete article") },
});

it("updates only supplied article fields and rejects empty or privileged patches", () => {
  expect(
    articleUpdateSchema.parse({
      slug: " New-Article ",
      status: "draft",
      subtitle: {},
      seo: {},
    }),
  ).toEqual({ slug: "new-article", status: "draft", subtitle: {}, seo: {} });
  for (const data of [
    {},
    { title: {} },
    { status: "hidden" },
    { status: "published", profileId: "other" },
    { seo: { roleId: "other" } },
    { variant: "default" },
  ]) {
    expect(articleUpdateSchema.safeParse(data).success).toBe(false);
  }
});
it("distinguishes omitted widget fields from clearing a field", () => {
  const material = {
    kind: "media",
    items: [{ fileStorageModuleFileId: input().requestId }],
  };
  expect(publicationWidgetUpdateSchema.parse({ material })).toEqual({
    material,
  });
  expect(
    publicationWidgetUpdateSchema.parse({ title: {}, material: null }),
  ).toEqual({
    title: {},
    material: null,
  });
  expect(publicationWidgetUpdateSchema.safeParse({}).success).toBe(false);
  expect(
    publicationWidgetUpdateSchema.safeParse({
      description: { en: "plain text" },
    }).success,
  ).toBe(false);
  expect(
    publicationWidgetUpdateSchema.safeParse({
      material: { ...material, items: [...material.items, ...material.items] },
    }).success,
  ).toBe(false);
});

it("accepts ordered photo placements with separate captions but rejects overlong captions", () => {
  const item = {
    fileStorageModuleFileId: input().requestId,
    description: { ru: "Фото 1", en: "First" },
  };
  const second = {
    fileStorageModuleFileId: "61ed455d-8cce-458f-9992-a12e1fcb449b",
    description: { en: "Second" },
  };
  const material = { kind: "media", items: [item, second] };
  expect(publicationWidgetUpdateSchema.parse({ material })).toEqual({
    material,
  });
  expect(
    publicationWidgetUpdateSchema.safeParse({
      material: {
        ...material,
        items: [item, { ...second, description: { en: "x".repeat(301) } }],
      },
    }).success,
  ).toBe(false);
});

it("normalizes locale entries and keeps a durable request UUID", () => {
  const data = input();
  expect(
    parseArticleCreateInput({
      ...data,
      title: { ru: "", ...data.title },
      description: { ...data.description, ru: document(" ") },
    }),
  ).toEqual({ ...data, title: { en: "SDK boundaries" } });
});

it.each([
  "profileId",
  "subjectId",
  "author",
  "variant",
  "slug",
  "adminTitle",
  "id",
])("rejects caller-controlled %s", (key) => {
  expect(
    articleCreateSchema.safeParse({ ...input(), [key]: "forged" }).success,
  ).toBe(false);
});

it("requires matching nonempty title/body locales", () => {
  expect(
    articleCreateSchema.safeParse({
      ...input(),
      title: { en: "Title", ru: "Other" },
    }).success,
  ).toBe(false);
  expect(
    articleCreateSchema.safeParse({
      ...input(),
      description: { en: document(" ") },
    }).success,
  ).toBe(false);
});

it("allows code blocks and rejects executable links, HTML and excessive nesting", () => {
  const data = input();
  const code = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "codeBlock",
        attrs: { language: "typescript" },
        content: [{ type: "text", text: "const count = 1;" }],
      },
    ],
  });
  expect(
    articleCreateSchema.safeParse({ ...data, description: { en: code } })
      .success,
  ).toBe(true);
  const unsafe = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Click",
            marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
          },
        ],
      },
    ],
  });
  expect(
    articleCreateSchema.safeParse({ ...data, description: { en: unsafe } })
      .success,
  ).toBe(false);
  expect(
    articleCreateSchema.safeParse({
      ...data,
      description: { en: "<script>alert(1)</script>" },
    }).success,
  ).toBe(false);
  let nested: object = { type: "text", text: "Body" };
  for (let index = 0; index < 25; index++)
    nested = { type: "blockquote", content: [nested] };
  expect(
    articleCreateSchema.safeParse({
      ...data,
      description: { en: JSON.stringify({ type: "doc", content: [nested] }) },
    }).success,
  ).toBe(false);
});

it.each([
  { listType: null, linkTitle: null },
  { listType: "a", linkTitle: "Release notes" },
])(
  "accepts TipTap ordered-list and link attributes (%o)",
  ({ listType, linkTitle }) => {
    const description = listWithLink(listType, linkTitle);
    expect(
      articleCreateSchema.safeParse({
        ...input(),
        description: { en: description },
      }).success,
    ).toBe(true);
  },
);

it.each([
  { listType: "decimal", linkTitle: null },
  { listType: null, linkTitle: "<b>release notes</b>" },
  { listType: null, linkTitle: "x".repeat(101) },
])(
  "rejects unsupported ordered-list type and link title (%o)",
  ({ listType, linkTitle }) => {
    const description = listWithLink(listType, linkTitle);
    expect(
      articleCreateSchema.safeParse({
        ...input(),
        description: { en: description },
      }).success,
    ).toBe(false);
  },
);

function listWithLink(listType: string | null, linkTitle: string | null) {
  return JSON.stringify({
    type: "doc",
    content: [
      {
        type: "orderedList",
        attrs: { start: 1, type: listType },
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "Release notes",
                    marks: [
                      {
                        type: "link",
                        attrs: {
                          href: "https://example.com/notes",
                          target: "_blank",
                          rel: "noopener noreferrer nofollow",
                          class: null,
                          title: linkTitle,
                        },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
}

describe("author publications", () => {
  const product = "84171eee-7d39-48b3-9584-8ef562b3d780";
  const second = "41ddab0f-27dc-4ba3-b42d-f56f1dde9ce9";
  const request = input();
  it.each([
    { type: "protectedBlock", attrs: { orderIndex: 0 } },
    { type: "slider", attrs: { id: null, photos: ["draft:" + product] } },
    { type: "image", attrs: { src: "draft:" + product, alt: "Cover" } },
    { type: "video", attrs: { src: "draft:" + product } },
    {
      type: "download",
      attrs: { src: "draft:" + product, name: "download.pdf" },
    },
    { type: "horizontalRule" },
  ])("rejects inline $type in the public introduction", (node) => {
    const { requestId, ...update } = request;
    const description = {
      en: JSON.stringify({ type: "doc", content: [node] }),
    };
    expect(
      authorArticleCreateSchema.safeParse({ ...request, description }).success,
    ).toBe(false);
    expect(
      articleUpdateSchema.safeParse({ ...update, description }).success,
    ).toBe(false);
  });
  it("keeps block boundaries, order and visibility separate from text edits", () => {
    const paragraph = JSON.parse(document("Intro")).content[0];
    const description = {
      en: JSON.stringify({
        type: "doc",
        attrs: { textBlockStarts: [1] },
        content: [paragraph, paragraph],
      }),
    };
    expect(
      authorArticleCreateSchema.safeParse({ ...request, description }).success,
    ).toBe(false);
    const widget = { orderIndex: 3, description: request.description };
    expect(publicationWidgetSchema.safeParse(widget).success).toBe(false);
    for (const visibility of ["public", "private"]) {
      expect(
        publicationWidgetSchema.parse({ ...widget, visibility }),
      ).toMatchObject({ ...widget, visibility });
      expect(
        publicationWidgetUpdateSchema.safeParse({ ...widget, visibility })
          .success,
      ).toBe(false);
    }
  });

  it("accepts title-less rich text and a slider with private files and buttons", () => {
    const root = publicationWidgetSchema.parse({
      visibility: "public",
      orderIndex: 0,
      description: { en: document("Body") },
    });
    expect(root.title).toEqual({});
    expect(root.description.en).toContain("Body");

    const section = publicationWidgetSchema.parse({
      visibility: "public",
      orderIndex: 1,
      material: {
        kind: "slider",
        items: [
          {
            description: { en: "A plain caption" },
            fileStorageModuleFileId: product.toUpperCase(),
            buttons: [{ title: { en: "Open" }, url: "/slides" }],
          },
        ],
      },
    });
    expect(section.description).toEqual({});
    expect(section.material).toMatchObject({
      kind: "slider",
      items: [
        {
          description: { en: "A plain caption" },
          fileStorageModuleFileId: product,
        },
      ],
    });
  });

  it.each([
    {
      kind: "media",
      items: [{ fileStorageModuleFileId: product, url: "/link" }],
    },
    { kind: "logotype", items: [{ url: "/link" }] },
    { kind: "slider", items: [{ title: { en: " " }, buttons: [] }] },
    { kind: "features", items: [{ title: { en: "Feature" }, url: "/link" }] },
    { kind: "buttons", items: [{ title: {}, url: "/link" }] },
    {
      kind: "buttons",
      items: [{ title: { en: "Link" }, url: "/\\example.com" }],
    },
    { kind: "slider", items: [{ url: "javascript:alert(1)" }] },
    { kind: "slider", items: [{ url: "//example.com" }] },
    {
      kind: "features",
      items: Array.from({ length: 5 }, () => ({
        buttons: Array.from({ length: 8 }, () => ({
          title: { en: "Link" },
          url: "/link",
        })),
      })),
    },
  ])("rejects unsafe or invalid material %#", (material) => {
    expect(
      publicationWidgetSchema.safeParse({
        visibility: "private",
        orderIndex: 0,
        material,
      }).success,
    ).toBe(false);
  });
  it.each([["ru"], ["en"], ["ru", "en"]])(
    "accepts independent language selections starting with %s",
    (...languages: string[]) => {
      const pasted = JSON.parse(listWithLink(null, "Release notes"));
      const link =
        pasted.content[0].content[0].content[0].content[0].marks[0].attrs;
      link.class = "external-link text-underline ".repeat(8);
      link.rel = "opener ".repeat(20);
      link.target = "_self";
      const translated = (v: string) =>
        Object.fromEntries(languages.map((lang) => [lang, v]));
      const text = translated(JSON.stringify(pasted));
      const content = {
        title: translated("Release notes"),
        subtitle: text,
        description: text,
      };
      const result = authorArticleCreateSchema.parse({
        ...request,
        ...content,
      });
      expect(Object.keys(result.description).sort()).toEqual(
        [...languages].sort(),
      );
      expect(
        publicationProductsSchema.parse({ productIds: [product, second] })
          .productIds,
      ).toEqual([product, second]);
      const block = publicationWidgetSchema.parse({
        visibility: "public",
        title: content.title,
        description: text,
        orderIndex: 0,
      });
      for (const parsed of [
        result.description,
        result.subtitle!,
        block.description,
      ]) {
        for (const value of Object.values(parsed)) {
          expect(value).toContain("https://example.com/notes");
          expect(value).not.toContain("external-link");
          expect(value).toContain("noopener noreferrer nofollow");
          expect(value).toContain('"target":"_blank"');
        }
      }
    },
  );
  it("reports the exact locale and field and tolerates a blank unused translation", () => {
    const draft = {
      ...request,
      title: { ...request.title, ru: "  " },
      description: { ...request.description, ru: document(" ") },
    };
    expect(authorArticleCreateSchema.safeParse(draft).success).toBe(true);
    const result = authorArticleCreateSchema.safeParse({
      ...draft,
      title: { ...request.title, ru: "Перевод" },
    });
    expect(result.success).toBe(true);
    expect(
      authorArticleCreateSchema.safeParse({
        ...request,
        subtitle: { en: document("a".repeat(501)) },
      }).error?.issues[0],
    ).toMatchObject({
      path: ["subtitle", "en"],
      params: { reason: "too-long" },
    });
  });
  it.each([
    { productIds: [product, product.toUpperCase()] },
    { productIds: [product], productId: null },
    { productIds: [second], productId: product },
    { productIds: ["invalid"] },
    {
      productIds: Array.from(
        { length: publicationProductLimit + 1 },
        (_, i) => product.slice(0, -3) + String(i).padStart(3, "0"),
      ),
    },
    { roleId: product },
  ])("rejects ambiguous or invalid audience inputs %#", (selection) => {
    expect(publicationProductsSchema.safeParse(selection).success).toBe(false);
    const { requestId, ...update } = request;
    expect(
      authorArticleCreateSchema.safeParse({ ...request, ...selection }).success,
    ).toBe(false);
    expect(
      articleUpdateSchema.safeParse({ ...update, ...selection }).success,
    ).toBe(false);
  });
  it("changes access products only through their own operation", () => {
    expect(
      publicationProductsSchema.parse({ productIds: [] }).productIds,
    ).toEqual([]);
    expect(
      publicationProductsSchema.safeParse({ productId: product }).success,
    ).toBe(false);
  });
});
