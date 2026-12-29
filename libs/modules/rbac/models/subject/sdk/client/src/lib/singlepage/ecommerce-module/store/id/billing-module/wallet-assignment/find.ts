"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindPath(props),
    undefined,
    ledgerTopics,
    (signal) =>
      api.ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFind(
        authorized(props, signal),
      ),
  );
}
export type IResult = ReturnType<typeof action>;
