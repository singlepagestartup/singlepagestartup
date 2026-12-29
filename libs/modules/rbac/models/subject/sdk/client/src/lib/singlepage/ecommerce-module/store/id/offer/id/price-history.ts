"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleStoreFindByIdOfferFindByIdPriceHistoryPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  ledgerTopics,
} from "../../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdPriceHistoryProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    ecommerceModuleStoreFindByIdOfferFindByIdPriceHistoryPath(props),
    props.params,
    ledgerTopics,
    (signal) =>
      api.ecommerceModuleStoreFindByIdOfferFindByIdPriceHistory(
        authorized(props, signal),
      ),
  );
}
export type IResult = ReturnType<typeof action>;
