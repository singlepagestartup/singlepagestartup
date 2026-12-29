"use client";

import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeCurrenciesPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../utils";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCurrencyFindResult"];
type IVariables =
  IServerProps["IEcommerceModuleStoreFindByIdCurrencyFindProps"];
export type IProps = IVariables & IQueryOptions;
export function action(props: IProps) {
  return useStoreQuery(
    storeCurrenciesPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCurrencyFind,
    Boolean(props.ecommerceModuleStoreId),
    [
      "billing.currencies",
      "rbac.subjects-to-ecommerce-module-stores",
      "ecommerce.stores",
      "rbac.subjects-to-roles",
      "rbac.roles-to-permissions",
      "rbac.permissions",
    ],
  );
}
