"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { authorized, mutate } from "../../../../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuoteProps"];
export function action(props: IProps) {
  return mutate(
    props.id,
    () =>
      api.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuote(
        authorized(props),
      ),
    false,
  );
}
export type IResult = ReturnType<typeof action>;
