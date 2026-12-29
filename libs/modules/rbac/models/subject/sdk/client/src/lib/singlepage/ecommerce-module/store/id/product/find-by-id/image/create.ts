"use client";

import { useMutation } from "@tanstack/react-query";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import { reconcileStoreProduct } from "../../cache";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdProductFindByIdImageCreateResult"];
type IVariables =
  IServerProps["IEcommerceModuleStoreFindByIdProductFindByIdImageCreateProps"];
export type IProps = IVariables;
export function action() {
  return useMutation({
    mutationKey: [
      `${route}/:id/ecommerce-module/stores/:storeId/products/:productId/images`,
    ],
    mutationFn: (variables: IProps) =>
      api.ecommerceModuleStoreFindByIdProductFindByIdImageCreate({
        ...variables,
        host: variables.host ?? clientHost,
        options: {
          ...variables.options,
          headers: saturateHeaders(variables.options?.headers),
        },
      }),
    onSuccess: (result, variables) =>
      reconcileStoreProduct(result, variables, "/images"),
  });
}
