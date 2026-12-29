"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { billingModuleWalletFindByIdTransferRecipientFindByIdPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../../../wallet-accounts";
export type IProps =
  IServerProps["IBillingModuleWalletFindByIdTransferRecipientFindByIdProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    billingModuleWalletFindByIdTransferRecipientFindByIdPath(props),
    props.params,
    ledgerTopics,
    (signal) =>
      api.billingModuleWalletFindByIdTransferRecipientFindById(
        authorized(props, signal),
      ),
  );
}
export type IResult = ReturnType<typeof action>;
