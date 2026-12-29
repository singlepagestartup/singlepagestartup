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
export type IProps = IServerProps["IBillingModuleJournalFindProps"] & {
  enabled?: boolean;
};
export function action(props: IProps) {
  return useWalletQuery(
    props,
    "/billing-module/journal",
    props.params,
    ledgerTopics,
    (signal) => api.billingModuleJournalFind(authorized(props, signal)),
  );
}
export type IResult = ReturnType<typeof action>;
