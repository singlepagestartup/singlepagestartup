"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFindPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFindProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFindPath(
      props,
    ),
    undefined,
    ledgerTopics,
    (signal) =>
      api.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFind(
        authorized(props, signal),
      ),
  );
}
export type IResult = ReturnType<typeof action>;
