"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { billingModuleWalletFindByIdPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../wallet-accounts";
export type IProps = IServerProps["IBillingModuleWalletFindByIdProps"] & {
  enabled?: boolean;
};
export function action(props: IProps) {
  return useWalletQuery(
    props,
    billingModuleWalletFindByIdPath(props),
    undefined,
    ledgerTopics,
    (signal) => api.billingModuleWalletFindById(authorized(props, signal)),
  );
}
export type IResult = ReturnType<typeof action>;
