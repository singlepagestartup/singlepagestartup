"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleStoreFindByIdBillingModuleWalletFindPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdBillingModuleWalletFindProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    ecommerceModuleStoreFindByIdBillingModuleWalletFindPath(props),
    undefined,
    ledgerTopics,
    (signal) =>
      api.ecommerceModuleStoreFindByIdBillingModuleWalletFind(
        authorized(props, signal),
      ),
  );
}
export type IResult = ReturnType<typeof action>;
