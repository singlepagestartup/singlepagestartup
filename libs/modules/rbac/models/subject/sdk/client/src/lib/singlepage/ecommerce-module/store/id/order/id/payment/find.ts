"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleStoreFindByIdOrderFindByIdPaymentFindPath } from "@sps/rbac/models/subject/sdk/model";
import {
  authorized,
  useWalletQuery,
  paymentTopics,
} from "../../../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdOrderFindByIdPaymentFindProps"] & {
    enabled?: boolean;
  };
export function action(props: IProps) {
  return useWalletQuery(
    props,
    ecommerceModuleStoreFindByIdOrderFindByIdPaymentFindPath(props),
    undefined,
    paymentTopics,
    (signal) =>
      api.ecommerceModuleStoreFindByIdOrderFindByIdPaymentFind(
        authorized(props, signal),
      ),
  );
}
export type IResult = ReturnType<typeof action>;
