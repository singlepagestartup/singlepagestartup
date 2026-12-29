import { route as categoryRoute } from "@sps/ecommerce/models/category/sdk/model";
import { route as attributeKeyRoute } from "@sps/ecommerce/models/attribute-key/sdk/model";
import { route as attributeKeysToAttributesRoute } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/model";
import { route as storesToAttributesRoute } from "@sps/ecommerce/relations/stores-to-attributes/sdk/model";
import { route as fileRoute } from "@sps/file-storage/models/file/sdk/model";
import { route as offerAttributesRoute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/model";
import { route as productAttributesRoute } from "@sps/ecommerce/relations/products-to-attributes/sdk/model";
import { route as productCategoriesRoute } from "@sps/ecommerce/relations/categories-to-products/sdk/model";
import { route as productMediaRoute } from "@sps/ecommerce/relations/products-to-file-storage-module-files/sdk/model";
import { route as offerRoute } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { route as attributeRoute } from "@sps/ecommerce/models/attribute/sdk/model";
import { route as productRoute } from "@sps/ecommerce/models/product/sdk/model";

import {
  clientHost,
  storeProductsPath,
  storeProductPath,
  type IStoreProductScope,
  route,
  type IStoreProductDetail,
  type IStoreCatalogDirectoryCreate,
  type IStoreCatalogDirectoryUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import {
  queryClient,
  consistencyQueryKey,
  invalidateRouteQueries,
} from "@sps/shared-frontend-client-api";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
export const storeProductTopics = [
  "rbac.subjects-to-roles",
  "rbac.subjects-to-ecommerce-module-products",
  "rbac.subjects-to-ecommerce-module-stores",
  "ecommerce.stores",
  "ecommerce.products",
  "ecommerce.stores-to-products",
  "ecommerce.stores-to-products-to-attributes",
  "ecommerce.products-to-attributes",
  "ecommerce.stores-to-attributes",
  "ecommerce.attributes",
  "ecommerce.attribute-keys",
  "ecommerce.attribute-keys-to-attributes",
  "ecommerce.attributes-to-billing-module-currencies",
  "billing.currencies",
];

export async function reconcileStoreProduct(
  result: IStoreProductDetail,
  variables: IStoreProductScope & { host?: string },
  operation = "",
) {
  const {
    id,
    ecommerceModuleStoreId: storeId,
    ecommerceModuleProductId: productId,
  } = variables;
  const path = storeProductsPath(variables);
  const detailPath = storeProductPath(variables);
  const detailKey = consistencyQueryKey(
    detailPath,
    undefined,
    variables.host ?? clientHost,
  );
  queryClient.setQueryData<IStoreProductDetail>(detailKey, result);
  globalActionsStore.getState().addAction({
    type: "mutation",
    name: `${detailPath}${operation}`,
    props: { id, storeId, productId },
    result: { id: result.product.id },
    timestamp: Date.now(),
    requestId: createId(),
  });
  await Promise.all(
    [
      path,
      productRoute,
      offerRoute,
      attributeRoute,
      productMediaRoute,
      productCategoriesRoute,
      productAttributesRoute,
      offerAttributesRoute,
      fileRoute,
      `${route}/${id}/ecommerce-module/catalogue-context`,
    ].map((target) => invalidateRouteQueries(queryClient, target)),
  );
}

export const directoryRoutes = {
  attributes: attributeRoute,
  "attribute-keys": attributeKeyRoute,
  categories: categoryRoute,
};
export async function reconcileDirectories(
  input: IStoreCatalogDirectoryCreate | IStoreCatalogDirectoryUpdate,
) {
  const kinds = new Set<IStoreCatalogDirectoryCreate["kind"]>([input.kind]);
  if (input.kind === "attributes" && "newKey" in input && input.newKey) {
    kinds.add("attribute-keys");
  }
  if (input.kind === "attribute-keys") {
    kinds.add("attributes");
  }
  const routes = [...kinds].map((kind) => directoryRoutes[kind]);
  if (input.kind === "attributes") {
    routes.push(attributeKeysToAttributesRoute, storesToAttributesRoute);
  }
  await queryClient.invalidateQueries({
    predicate: (query) => {
      const key = String(query.queryKey[0]);
      return (
        routes.some((route) => key === route || key.startsWith(route + "/")) ||
        (key.startsWith(route + "/") &&
          ([...kinds].some(
            (kind) =>
              key.includes(`/directories/${kind}/`) ||
              key.endsWith(`/directories/${kind}`),
          ) ||
            /\/ecommerce-module\/stores\/[^/]+\/products\/[^/]+$/.test(key) ||
            key.endsWith("/ecommerce-module/catalogue-context")))
      );
    },
  });
}
