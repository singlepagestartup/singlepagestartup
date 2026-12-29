"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleStoreFindByIdBillingModuleWalletOptionsPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdBillingModuleWalletOptionsProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    ecommerceModuleStoreFindByIdBillingModuleWalletOptionsPath(props),
    undefined,
    ledgerTopics,
    (signal) =>
      api.ecommerceModuleStoreFindByIdBillingModuleWalletOptions(
        authorized(props, signal),
      ),
  );
}
export type IResult = ReturnType<typeof action>;
