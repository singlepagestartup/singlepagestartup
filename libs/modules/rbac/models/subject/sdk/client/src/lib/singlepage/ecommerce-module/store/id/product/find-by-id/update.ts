"use client";
import { route as productRoute } from "@sps/ecommerce/models/product/sdk/model";

import { useMutation } from "@tanstack/react-query";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  clientHost,
  storeDirectoryPath,
  route,
} from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  queryClient,
  patchInListQueries,
  invalidateRouteQueries,
} from "@sps/shared-frontend-client-api";
import { reconcileStoreProduct } from "../cache";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdProductFindByIdUpdateResult"];
type IVariables =
  IServerProps["IEcommerceModuleStoreFindByIdProductFindByIdUpdateProps"];
export type IProps = IVariables;
export function action() {
  return useMutation({
    mutationKey: [
      `${route}/:id/ecommerce-module/stores/:storeId/products/:productId`,
    ],
    mutationFn: (variables: IProps) =>
      api.ecommerceModuleStoreFindByIdProductFindByIdUpdate({
        ...variables,
        host: variables.host ?? clientHost,
        options: {
          ...variables.options,
          headers: saturateHeaders(variables.options?.headers),
        },
      }),
    async onSuccess(result, variables) {
      if (variables.data.product || variables.data.translations) {
        patchInListQueries(
          queryClient,
          productRoute,
          variables.ecommerceModuleProductId,
          result.product,
        );
      }
      if (
        variables.data.priceFormula ||
        variables.data.relation?.kind.endsWith("-attribute")
      ) {
        await invalidateRouteQueries(
          queryClient,
          storeDirectoryPath({ ...variables, kind: "attributes" }),
        );
      }
      await reconcileStoreProduct(result, variables);
    },
  });
}
