"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleOrderFindByIdWalletOptionsPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  paymentTopics,
} from "../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleOrderFindByIdWalletOptionsProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    ecommerceModuleOrderFindByIdWalletOptionsPath(props),
    props.params,
    paymentTopics,
    (signal) =>
      api.ecommerceModuleOrderFindByIdWalletOptions(authorized(props, signal)),
  );
}
export type IResult = ReturnType<typeof action>;
