import { route as fileRoute } from "@sps/file-storage/models/file/sdk/model";
import { route as offerAttributesRoute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/model";
import { route as productAttributesRoute } from "@sps/ecommerce/relations/products-to-attributes/sdk/model";
import { route as productCategoriesRoute } from "@sps/ecommerce/relations/categories-to-products/sdk/model";
import { route as productMediaRoute } from "@sps/ecommerce/relations/products-to-file-storage-module-files/sdk/model";
import { route as offerRoute } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { route as attributeRoute } from "@sps/ecommerce/models/attribute/sdk/model";
import { route as productRoute } from "@sps/ecommerce/models/product/sdk/model";

import {
  useMutation,
  type UseMutationOptions,
  type DefaultError,
} from "@tanstack/react-query";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  clientHost,
  storeProductCountPath,
  storeProductsPath,
  route,
} from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  queryClient,
  appendToListQueries,
  invalidateRouteQueries,
} from "@sps/shared-frontend-client-api";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdProductCreateResult"];
type IVariables =
  IServerProps["IEcommerceModuleStoreFindByIdProductCreateProps"];
export interface IProps {
  reactQueryOptions?: Partial<
    UseMutationOptions<IResult, DefaultError, IVariables>
  >;
}
export function action(props: IProps = {}) {
  const { onSuccess, ...options } = props.reactQueryOptions ?? {};
  return useMutation<IResult, DefaultError, IVariables>({
    ...options,
    mutationKey: [`${route}/:id/ecommerce-module/stores/:storeId/products`],
    mutationFn: (variables) =>
      api.ecommerceModuleStoreFindByIdProductCreate({
        ...variables,
        host: variables.host ?? clientHost,
        options: {
          ...variables.options,
          headers: saturateHeaders(variables.options?.headers),
        },
      }),
    async onSuccess(...args) {
      const [data, variables] = args;
      appendToListQueries(queryClient, productRoute, data.product);
      appendToListQueries(queryClient, offerRoute, data.offer);
      const relationRoutes = [
        offerAttributesRoute,
        attributeRoute,
        productAttributesRoute,
      ];
      if (variables.data.categoryIds?.length) {
        relationRoutes.push(productCategoriesRoute);
      }

      if (variables.images?.length) {
        relationRoutes.push(productMediaRoute, fileRoute);
      }
      await Promise.all(
        relationRoutes.map((target) =>
          invalidateRouteQueries(queryClient, target),
        ),
      );
      await queryClient.invalidateQueries({
        predicate: (query) =>
          [
            `${productRoute}/count`,
            `${offerRoute}/count`,
            `${route}/${variables.id}/ecommerce-module/catalogue-context`,
            `${route}/${variables.id}/ecommerce-module/stores`,
            storeProductCountPath({
              id: variables.id,
              ecommerceModuleStoreId: data.offer.storeId,
            }),
            `${route}/${variables.id}/ecommerce-module/stores/${data.offer.storeId}/crm-module/task-options`,
          ].includes(String(query.queryKey[0])) ||
          query.queryKey[0] === storeProductsPath(variables),
      });
      globalActionsStore.getState().addAction({
        type: "mutation",
        name: storeProductsPath(variables),
        props: { id: variables.id, data: variables.data },
        result: data,
        timestamp: Date.now(),
        requestId: createId(),
      });
      await onSuccess?.(...args);
    },
  });
}
