"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeOrderPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdOrderFindByIdProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdOrderFindByIdResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeOrderPath(props),
    props,
    api.ecommerceModuleStoreFindByIdOrderFindById,
    Boolean(props.ecommerceModuleStoreId && props.ecommerceModuleOrderId),
    [
      "rbac.subjects-to-ecommerce-module-orders",
      "rbac.roles",
      "ecommerce.stores-to-orders",
      "rbac.subjects-to-roles",
      "social.profiles-to-chats",
      "ecommerce.orders-to-products",
      "ecommerce.products",
      "ecommerce.stores-to-products",
      "ecommerce.orders-to-billing-module-payment-intents",
      "billing.payment-intents",
      "billing.payment-intents-to-currencies",
      "billing.payment-intents-to-invoices",
      "billing.currencies",
      "billing.invoices",
    ],
  );
}
