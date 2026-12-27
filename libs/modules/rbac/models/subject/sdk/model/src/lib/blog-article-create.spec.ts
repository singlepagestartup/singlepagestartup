import {
  publicationCreateSchema,
  publicationUpdateSchema,
  publicationWidgetSchema,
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
  const request = { ...input(), visibility: "private" };

  it("preserves paragraph groups and only accepts ordered boundaries inside the publication body", () => {
    const paragraph = {
      type: "paragraph",
      content: [{ type: "text", text: "Body" }],
    };
    const draft = (textBlockStarts: unknown) => ({
      ...request,
      description: {
        en: JSON.stringify({
          type: "doc",
          attrs: { textBlockStarts },
          content: [paragraph, { type: "paragraph" }, paragraph, paragraph],
        }),
      },
    });
    const data = draft([2, 3]);
    expect(publicationCreateSchema.parse(data).description).toEqual(
      data.description,
    );
    for (const invalid of [[0], [1, 1], [2, 1], [4], [1.5], ["2"]]) {
      expect(publicationCreateSchema.safeParse(draft(invalid)).success).toBe(
        false,
      );
    }
  });

  it("accepts download blocks but never embeds private content or duplicate positions in the public body", () => {
    const file = {
      type: "download",
      attrs: { src: "draft:" + product, name: "presentation.png" },
    };
    const slot = { type: "protectedBlock", attrs: { orderIndex: 0 } };
    const description = (...content: object[]) => ({
      en: JSON.stringify({ type: "doc", content }),
    });
    const input = { ...request, description: description(file, slot) };
    expect(publicationCreateSchema.parse(input).description).toEqual(
      input.description,
    );
    const update = { title: input.title, description: input.description };
    expect(
      publicationUpdateSchema.safeParse({ ...update, visibility: "private" })
        .success,
    ).toBe(true);
    expect(
      publicationUpdateSchema.safeParse({ ...update, visibility: "public" })
        .success,
    ).toBe(false);
    expect(
      publicationCreateSchema.safeParse({ ...input, visibility: "public" })
        .success,
    ).toBe(false);
    for (const invalid of [
      description(slot, slot),
      description({ ...slot, attrs: { orderIndex: 0, fileId: second } }),
      description({ ...slot, attrs: { orderIndex: 0.5 } }),
      description({ ...file, attrs: { ...file.attrs, name: "../secret.pdf" } }),
      description({
        ...file,
        attrs: { ...file.attrs, src: "/api/private-media/files/" + product },
      }),
    ]) {
      expect(
        publicationCreateSchema.safeParse({ ...request, description: invalid })
          .success,
      ).toBe(false);
    }
  });

  it("accepts photo slides in either introduction and rejects mixed, empty or nested carousels", () => {
    const first = `draft:${product}`;
    const photos = [first, `draft:${second}`];
    const slider = { type: "slider", attrs: { id: null, photos } };
    const body = (node: object) =>
      JSON.stringify({ type: "doc", content: [node] });
    for (const visibility of ["public", "private"]) {
      const description = { en: body(slider) };
      expect(
        publicationCreateSchema.parse({ ...request, visibility, description })
          .description,
      ).toEqual(description);
    }
    for (const node of [
      { type: "paragraph", content: [slider] },
      { ...slider, attrs: { title: "Title", photos } },
      { ...slider, attrs: { id: "other", photos } },
      ...[[], [first, first], ["https://example.test/a.jpg"], [first, 42]].map(
        (photos) => ({ ...slider, attrs: { photos } }),
      ),
    ]) {
      expect(
        publicationCreateSchema.safeParse({
          ...request,
          description: { en: body(node) },
        }).success,
      ).toBe(false);
    }
    expect(
      publicationCreateSchema.safeParse({
        ...request,
        subtitle: { en: body(slider) },
      }).success,
    ).toBe(false);
  });

  it("allows a standalone video as the entire public body but rejects mixed, nested and external videos", () => {
    const src = `draft:${product}`;
    const video = { type: "video", attrs: { src } };
    const body = (node: object) =>
      JSON.stringify({ type: "doc", content: [node] });
    for (const visibility of ["public", "private"]) {
      const description = { en: body(video) };
      expect(
        publicationCreateSchema.parse({ ...request, visibility, description })
          .description,
      ).toEqual(description);
    }
    for (const node of [
      { ...video, attrs: { src, title: "Title" } },
      { ...video, attrs: { src: "https://example.test/clip.mp4" } },
      {
        ...video,
        attrs: {
          src: `/public/file-storage/dynamic/publication-images/${product}.webp`,
        },
      },
      { type: "paragraph", content: [video] },
      { ...video, content: [{ type: "text", text: "caption" }] },
    ]) {
      expect(
        publicationCreateSchema.safeParse({
          ...request,
          description: { en: body(node) },
        }).success,
      ).toBe(false);
    }
    expect(
      publicationCreateSchema.safeParse({
        ...request,
        subtitle: { en: body(video) },
      }).success,
    ).toBe(false);
    expect(
      publicationCreateSchema.safeParse({
        ...request,
        description: {
          en: body(video),
          ru: body({ type: "image", attrs: { src, alt: "" } }),
        },
      }).success,
    ).toBe(false);
  });

  it("accepts a photo-only public introduction and confines images to that field", () => {
    const image = {
      type: "image",
      attrs: { src: `draft:${product}`, alt: "A lighthouse" },
    };
    const photo = JSON.stringify({ type: "doc", content: [image] });
    for (const visibility of ["public", "private"]) {
      expect(
        publicationCreateSchema.parse({
          ...request,
          visibility,
          title: { en: "Lighthouse" },
          description: { en: photo },
        }).description,
      ).toEqual({ en: photo });
    }
    expect(
      publicationCreateSchema.safeParse({ ...request, subtitle: { en: photo } })
        .success,
    ).toBe(false);
    expect(
      publicationWidgetSchema.safeParse({
        orderIndex: 0,
        description: { en: photo },
      }).success,
    ).toBe(false);
    const external = JSON.stringify({
      type: "doc",
      content: [
        {
          ...image,
          attrs: { src: "https://example.test/photo", alt: "External" },
        },
      ],
    });
    expect(
      publicationCreateSchema.safeParse({
        ...request,
        description: { en: external },
      }).success,
    ).toBe(false);
  });

  it("accepts title-less rich text and a slider with private files and buttons", () => {
    const root = publicationWidgetSchema.parse({
      orderIndex: 0,
      description: { en: document("Body") },
    });
    expect(root.title).toEqual({});
    expect(root.description.en).toContain("Body");

    const section = publicationWidgetSchema.parse({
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
      publicationWidgetSchema.safeParse({ orderIndex: 0, material }).success,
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
      const result = publicationCreateSchema.parse({
        ...request,
        ...content,
        productIds: [product, second],
      });
      expect(Object.keys(result.description).sort()).toEqual(
        [...languages].sort(),
      );
      expect(result.productIds).toEqual([product, second]);
      const block = publicationWidgetSchema.parse({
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
    expect(publicationCreateSchema.safeParse(draft).success).toBe(true);
    const result = publicationCreateSchema.safeParse({
      ...draft,
      title: { ...request.title, ru: "Перевод" },
    });
    expect(result.error?.issues[0]).toMatchObject({
      path: ["description", "ru"],
      params: { reason: "required" },
    });
    expect(
      publicationCreateSchema.safeParse({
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
    const { requestId, ...update } = request;
    expect(
      publicationCreateSchema.safeParse({ ...request, ...selection }).success,
    ).toBe(false);
    expect(
      publicationUpdateSchema.safeParse({ ...update, ...selection }).success,
    ).toBe(false);
  });
  it("distinguishes keeping, clearing and selecting legacy access", () => {
    const { requestId, ...update } = request;
    expect(publicationUpdateSchema.parse(update).productIds).toBeUndefined();
    expect(
      publicationUpdateSchema.parse({ ...update, productIds: [] }).productIds,
    ).toEqual([]);
    expect(
      publicationUpdateSchema.parse({ ...update, productId: product })
        .productId,
    ).toBe(product);
  });
});
