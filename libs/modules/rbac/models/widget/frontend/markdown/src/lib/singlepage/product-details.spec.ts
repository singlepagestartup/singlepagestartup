/**
 * BDD Suite: Public product details
 * Given a public product with related categories and authors
 * When Startup disables its category placement
 * Then Markdown still shows public authors with no category lookup
 */
import {
  defineMarkdownRelation,
  type IContentReadContext,
} from "@sps/shared-frontend-api";
import { content as ecommerceModuleCategoriesToProductsContent } from "@sps/ecommerce/relations/categories-to-products/frontend/markdown";
import { api as ecommerceModuleCategoriesToProductsApi } from "@sps/ecommerce/relations/categories-to-products/sdk/server";
import { productDetails } from "./product-details";

afterEach(() => {
  jest.restoreAllMocks();
});

/** BDD Scenario: Disabling categories preserves the bounded author lookup. */
it("keeps the author projection when Startup disables category-product links", async () => {
  const effective = defineMarkdownRelation(
    ecommerceModuleCategoriesToProductsContent,
    {
      variants: { default: false },
    },
  );
  jest.replaceProperty(
    ecommerceModuleCategoriesToProductsContent,
    "variants",
    effective.variants,
  );
  const find = jest.fn(async () => [{ id: "author", variant: "author" }]);
  const context = {
    pathname: "/ecommerce/products/document",
    language: "en",
    routeRecord: () => ({ id: "product", variant: "default" }),
    find,
    read: jest.fn(),
  } satisfies IContentReadContext;

  await expect(productDetails(context)).resolves.toEqual([
    { source: "social/models/profile", id: "author", view: "link" },
  ]);
  expect(find).not.toHaveBeenCalledWith(
    ecommerceModuleCategoriesToProductsApi.find,
    expect.anything(),
  );
  expect(find).toHaveBeenCalledTimes(1);
});
