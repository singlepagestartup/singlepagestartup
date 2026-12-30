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
  const params = {
    ...props.params,
    timeZone:
      props.params?.timeZone ??
      Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  return useWalletQuery(
    props,
    "/billing-module/transactions",
    params,
    ledgerTopics,
    (signal) =>
      api.billingModuleTransactionFind(
        authorized({ ...props, params }, signal),
      ),
  );
}
export type IResult = ReturnType<typeof action>;
