"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryPath(props),
    props.params,
    ledgerTopics,
    (signal) =>
      api.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistory(
        authorized(props, signal),
      ),
  );
}
export type IResult = ReturnType<typeof action>;
