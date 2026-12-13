import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { content as storeContent } from "@sps/ecommerce/models/store/frontend/markdown";

export { render } from "./Markdown";

export const policy = {
  fields: { title: 2, paragraphs: ["description"] },
  async children(context) {
    const variants = Object.entries(storeContent.variants)
      .filter(([, variant]) => variant.card)
      .map(([name]) => name);
    if (!storeContent.api || !variants.length) {
      return [];
    }

    const rows = await context.find(storeContent.api.find, {
      module: "ecommerce",
      params: { orderBy: { and: [{ column: "id", method: "asc" }] } },
      variants,
      limit: 30,
    });
    return rows.map(({ id }) => ({
      source: "ecommerce/models/store",
      id,
      view: "card",
    }));
  },
} satisfies IContentModelVariant;
