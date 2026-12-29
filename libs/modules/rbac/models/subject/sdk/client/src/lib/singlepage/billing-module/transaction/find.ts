"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../wallet-accounts";
export type IProps = IServerProps["IBillingModuleTransactionFindProps"] & {
  enabled?: boolean;
};
export function action(props: IProps) {
  return useWalletQuery(
    props,
    "/billing-module/transactions",
    props.params,
    ledgerTopics,
    (signal) => api.billingModuleTransactionFind(authorized(props, signal)),
  );
}
export type IResult = ReturnType<typeof action>;
