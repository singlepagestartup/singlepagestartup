import type {
  IContentChildRef,
  IContentReadContext,
} from "@sps/shared-backend-api";
import { api as categoriesToProductsApi } from "@sps/ecommerce/relations/categories-to-products/sdk/server";
import { productAuthors } from "@sps/social/models/profile/backend/app/api/src/lib/service/singlepage/content/registry";

export async function productDetails(
  context: IContentReadContext,
): Promise<IContentChildRef[]> {
  const product = context.routeRecord("ecommerce/models/product");
  if (!product) {
    return [];
  }
  const [categoryLinks, authors] = await Promise.all([
    context.find(categoriesToProductsApi.find, {
      module: "ecommerce",
      params: {
        filters: {
          and: [{ column: "productId", method: "eq", value: product.id }],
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
    }),
    productAuthors(context, product.id),
  ]);
  const categories: IContentChildRef[] = [];
  for (const link of categoryLinks) {
    if (link.productId === product.id && typeof link.categoryId === "string") {
      categories.push({
        source: "ecommerce/models/category",
        id: link.categoryId,
        view: "link",
      });
    }
  }
  return [...categories, ...authors];
}
