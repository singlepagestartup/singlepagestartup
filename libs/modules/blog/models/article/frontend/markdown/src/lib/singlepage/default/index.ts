import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

const articleLink = { path: "/blog/articles" };

export const policy = {
  fields: { title: 1, paragraphs: ["subtitle", "description"] },
  card: {
    title: 3,
    paragraphs: ["subtitle"],
    link: articleLink,
  },
  views: {
    "guide-card": { title: 3, link: articleLink },
    "related-products": {},
  },
} satisfies IContentModelVariant;
