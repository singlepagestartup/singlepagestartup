"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { billingModuleWalletFindByIdHistoryPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../../wallet-accounts";
export type IProps =
  IServerProps["IBillingModuleWalletFindByIdHistoryProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    billingModuleWalletFindByIdHistoryPath(props),
    props.params,
    ledgerTopics,
    (signal) =>
      api.billingModuleWalletFindByIdHistory(authorized(props, signal)),
  );
}
export type IResult = ReturnType<typeof action>;
