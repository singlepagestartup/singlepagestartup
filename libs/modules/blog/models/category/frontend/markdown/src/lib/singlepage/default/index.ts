import type { IContentModelVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  fields: { title: 1, paragraphs: ["subtitle", "description"] },
  card: {
    title: 3,
    paragraphs: ["subtitle"],
    link: { path: "/blog/categories" },
  },
} satisfies IContentModelVariant;
