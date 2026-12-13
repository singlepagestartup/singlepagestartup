import {
  defineMarkdownModel,
  type IContentRenderChild,
  type IContentRenderContext,
} from "@sps/shared-frontend-api";
import {
  ContentDocument,
  createContentPolicy,
  defaultContentLimits,
} from "@sps/shared-frontend-api/markdown";
import { content as article } from "../variants";
import { render as renderGuideCard } from "../guide-card/Markdown";
import { render } from "./Markdown";

const relation = "blog/relations/articles-to-file-storage-module-files";
const cover = (id: string, relationVariant: string): IContentRenderChild => ({
  source: "file-storage/models/file",
  id,
  relation,
  relationVariant,
  blocks: [
    { type: "image", alt: "", src: "https://example.test/" + id + ".webp" },
  ],
});
const heading = { type: "heading", level: 3, text: "An article" } as const;
const standard = cover("article", "default");
const guide = cover("guide", "guide-cover");
const context = {
  data: { id: "article", variant: "default" },
  language: "en",
  blocks: [heading],
  children: [standard, cover("second", "default"), guide],
  project: () => [],
} satisfies IContentRenderContext;

it("places the first ordered standard cover before a regular card heading", () => {
  expect(render({ ...context, view: "card" })).toEqual([
    ...standard.blocks,
    heading,
  ]);
});

it("uses a guide cover ahead of standard covers, falling back when no guide cover is available", () => {
  expect(renderGuideCard({ ...context, view: "guide-card" })).toEqual([
    ...guide.blocks,
    heading,
  ]);
  expect(
    renderGuideCard({ ...context, view: "guide-card", children: [standard] }),
  ).toEqual([...standard.blocks, heading]);
});

it.each(["card", "guide-card"])(
  "uses a Startup override for %s while preserving the other named view",
  async (view) => {
    const source = "blog/models/article";
    const savedArticle = {
      id: "10000000-0000-4000-8000-000000000001",
      variant: "default",
      title: { en: "An article" },
      slug: "an-article",
    };
    const replacement = { type: "paragraph", text: "Startup layout" } as const;
    const standardBlocks = [
      heading,
      {
        type: "link",
        text: "An article",
        href: "/en/blog/articles/an-article",
      },
    ];
    const policy = createContentPolicy({
      blog: {
        models: {
          article: defineMarkdownModel(article, {
            api: {
              find: async () => [savedArticle],
              findById: async () => savedArticle,
            },
            renderers: { [view]: () => [replacement] },
          }),
          widget: {
            variants: {
              default: {
                children: async () =>
                  ["card", "guide-card"].map((view) => ({
                    source,
                    id: savedArticle.id,
                    view,
                  })),
              },
            },
          },
        },
        relations: {},
      },
    });
    const document = new ContentDocument(
      policy,
      defaultContentLimits,
      "/en",
      "en",
    );
    const expected =
      view === "card"
        ? [replacement, ...standardBlocks]
        : [...standardBlocks, replacement];

    await expect(
      document.blocks("blog/models/widget", {
        id: "10000000-0000-4000-8000-000000000002",
        variant: "default",
      }),
    ).resolves.toEqual({ blocks: expected });
  },
);
