import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { content as articles } from "@sps/blog/models/article/frontend/markdown";
import { list } from "../projection";

export { render } from "./Markdown";

export const policy = {
  ...list,
  async children(context) {
    const variants = Object.entries(articles.variants)
      .filter(([, variant]) => variant.card)
      .map(([name]) => name);
    if (!articles.api || !variants.length) {
      return [];
    }

    const entries = await context.find(articles.api.find, {
      module: "blog",
      variants,
      limit: 6,
      params: {
        filters: {
          and: [{ column: "variant", method: "inArray", value: variants }],
        },
        orderBy: {
          and: [
            { column: "createdAt", method: "desc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    return entries.map(({ id }) => ({
      source: "blog/models/article",
      id,
      view: "card",
    }));
  },
} satisfies IContentModelVariant;
