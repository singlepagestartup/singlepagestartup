import {
  defineMarkdownModel,
  defineMarkdownRelation,
  inheritMarkdownVariants,
  nonPublicMarkdownModel,
  nonPublicMarkdownRelation,
  type IContentModelVariant,
  type IContentRelationVariant,
} from "@sps/shared-frontend-api";
import {
  ContentDocument,
  createContentPolicy,
  defaultContentLimits,
} from "@sps/shared-frontend-api/markdown";

const heading = { fields: { title: 2 } } satisfies IContentModelVariant;
const body = {
  fields: { paragraphs: ["description"] },
} satisfies IContentModelVariant;
const api = { find: async () => [] };

it("inherits only declared public variants and applies explicit overrides by key", () => {
  const variants = inheritMarkdownVariants<IContentModelVariant>(
    [
      "default",
      "card",
      "link",
      "hidden",
      "draft",
      "noindex",
      "private",
      "find",
      "find-by-id",
      "loading",
      "subject-me-ecommerce-module-deposit-find",
    ],
    heading,
    {
      card: body,
      link: false,
      hidden: body,
      noindex: body,
      find: body,
      "startup-variant": body,
    },
  );
  expect(variants).toEqual({
    default: heading,
    card: body,
    "subject-me-ecommerce-module-deposit-find": heading,
    "startup-variant": body,
  });
});

it("keeps undeclared model overrides inherited and can disable public variants", () => {
  const base = {
    api,
    requireExactRead: true,
    variants: { default: heading, card: heading, link: heading, hidden: body },
  };
  const model = defineMarkdownModel(base, {
    requireExactRead: false,
    routeSource: "site.documents",
    variants: {
      card: body,
      default: false,
      hidden: heading,
      noindex: heading,
    },
  });
  expect(model).toEqual({
    api,
    requireExactRead: false,
    routeSource: "site.documents",
    variants: { card: body, link: heading },
  });
  expect(base.variants.default).toBe(heading);
});

it("inherits relation placements and nodes independently and can disable either one", () => {
  const placement = {
    parent: "site/models/document",
    parentKey: "documentId",
    childKey: "id",
    source: "site/relations/documents-to-labels",
  } satisfies IContentRelationVariant;
  const chrome = { ...placement, scope: "chrome" } as const;
  const relation = defineMarkdownRelation(
    {
      api,
      variants: { default: placement, additional: placement, footer: chrome },
      nodes: { default: heading, additional: heading, footer: body },
    },
    {
      variants: { default: chrome, footer: false, hidden: placement },
      nodes: {
        default: body,
        additional: false,
        hidden: heading,
        noindex: body,
      },
    },
  );
  expect(relation).toEqual({
    api,
    variants: { default: chrome, additional: placement },
    nodes: { default: body, footer: body },
  });
});

it("registers no graph sources or routes for explicitly non-public entities", () => {
  expect(nonPublicMarkdownModel.api).toBeUndefined();
  expect(nonPublicMarkdownRelation.api).toBeUndefined();
  const graph = createContentPolicy({
    site: {
      models: {
        accounts: nonPublicMarkdownModel,
        secretDocuments: {
          ...nonPublicMarkdownModel,
          routeSource: "site.secretDocuments",
        },
      },
      relations: {
        "accounts-to-secret-documents": nonPublicMarkdownRelation,
      },
    },
  });
  expect(graph.sources.size).toBe(0);
  expect(graph.routeSources.size).toBe(0);
});

it("renders an opted-in slug and skips relation reads into a non-public endpoint", async () => {
  const find = jest.fn(async () => []);
  const graph = createContentPolicy({
    site: {
      models: {
        document: defineMarkdownModel({
          api,
          variants: inheritMarkdownVariants(["default", "hidden"], {
            fields: { title: 2, titleField: "slug" },
          }),
        }),
        account: nonPublicMarkdownModel,
      },
      relations: {
        "documents-to-accounts": defineMarkdownRelation({
          api: { find },
          variants: inheritMarkdownVariants(["default", "hidden"], {
            parent: "site/models/document",
            parentKey: "documentId",
            childKey: "accountId",
            source: "site/models/account",
          }),
        }),
      },
    },
  });
  const document = new ContentDocument(graph, defaultContentLimits, "/", "en");
  await expect(
    document.blocks("site/models/document", {
      id: "10000000-0000-4000-8000-000000000001",
      variant: "default",
      slug: "public-guide",
      secret: "private token",
    }),
  ).resolves.toEqual({
    blocks: [{ type: "heading", level: 2, text: "public-guide" }],
  });
  expect(find).not.toHaveBeenCalled();
});
