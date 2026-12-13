import type { IContentRenderContext } from "@sps/shared-frontend-api";
import { render } from "./Markdown";

const title = { type: "heading", level: 2, text: "Find guides" } as const;
const article = {
  type: "link",
  text: "Begin here",
  href: "/en/blog/articles/intro",
} as const;
const intro = { type: "paragraph", text: "Practical articles" } as const;
const context = {
  language: "en",
  data: { id: "grid", variant: "article-find-grid" },
  project: () => [],
  blocks: [title],
  children: [
    {
      id: "intro",
      source: "blog/models/article",
      relation: "blog/relations/widgets-to-articles",
      blocks: [article],
    },
  ],
} satisfies IContentRenderContext;

it("uses the presentation frame before the article rows without adding a fallback heading", () => {
  expect(
    render({
      ...context,
      children: [
        ...context.children,
        {
          id: "frame",
          source: "website-builder/models/widget",
          relation: "blog/relations/widgets-to-website-builder-module-widgets",
          blocks: [title, intro],
        },
      ],
    }),
  ).toEqual([title, intro, article]);
});

it("renders its own heading when a grid has no public presentation frame", () => {
  expect(render(context)).toEqual([title, article]);
});
