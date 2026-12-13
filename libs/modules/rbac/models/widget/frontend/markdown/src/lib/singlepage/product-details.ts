import type {
  IContentChildRef,
  IContentReadContext,
} from "@sps/shared-frontend-api";
import { content as categoryContent } from "@sps/ecommerce/models/category/frontend/markdown";
import { content as categoryProducts } from "@sps/ecommerce/relations/categories-to-products/frontend/markdown";
import { productAuthors } from "@sps/social/models/profile/frontend/markdown";
import { defaultPlacements } from "./placements";

const categorySource = "ecommerce/models/category";
const productSource = "ecommerce/models/product";

async function productCategories(
  context: IContentReadContext,
  productId: string,
): Promise<IContentChildRef[]> {
  const placements = defaultPlacements(categoryProducts, {
    parent: categorySource,
    parentKey: "categoryId",
    source: productSource,
    childKey: "productId",
  }).filter(
    ({ parentView, view }) =>
      (!parentView || parentView === "all") && view === "card",
  );
  const linkVariants = Object.entries(categoryContent.variants)
    .filter(([, variant]) => variant.link)
    .map(([name]) => name);
  const variants = linkVariants.filter(
    (name) =>
      !categoryContent.variants[name]?.leaf &&
      placements.some(
        ({ parentVariants }) =>
          !parentVariants || parentVariants.includes(name),
      ),
  );
  if (!categoryProducts.api || !categoryContent.api || !variants.length) {
    return [];
  }

  const links = await context.find(categoryProducts.api.find, {
    module: "ecommerce",
    params: {
      filters: {
        and: [
          { column: "productId", method: "eq", value: productId },
          { column: "variant", method: "eq", value: "default" },
        ],
      },
      orderBy: {
        and: [
          { column: "orderIndex", method: "asc" },
          { column: "id", method: "asc" },
        ],
      },
    },
    variants: ["default"],
    limit: 20,
  });
  let ids = links.flatMap((link) => {
    if (link.productId === productId && typeof link.categoryId === "string") {
      return [link.categoryId];
    }
    return [];
  });
  if (ids.length && variants.length !== linkVariants.length) {
    const categories = await context.find(categoryContent.api.find, {
      module: "ecommerce",
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
      variants,
      limit: ids.length,
    });
    const allowed = new Set(categories.map(({ id }) => id));
    ids = ids.filter((id) => allowed.has(id));
  }
  return ids.map((id) => ({ source: categorySource, id, view: "link" }));
}

export async function productDetails(
  context: IContentReadContext,
): Promise<IContentChildRef[]> {
  const product = context.routeRecord(productSource);
  if (!product) {
    return [];
  }
  const [categories, authors] = await Promise.all([
    productCategories(context, product.id),
    productAuthors(context, product.id),
  ]);
  return [...categories, ...authors];
}
