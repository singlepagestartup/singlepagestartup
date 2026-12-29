"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleOrderFindByIdPaymentFindPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  paymentTopics,
} from "../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleOrderFindByIdPaymentFindProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    ecommerceModuleOrderFindByIdPaymentFindPath(props),
    undefined,
    paymentTopics,
    (signal) =>
      api.ecommerceModuleOrderFindByIdPaymentFind(authorized(props, signal)),
  );
}
export type IResult = ReturnType<typeof action>;
