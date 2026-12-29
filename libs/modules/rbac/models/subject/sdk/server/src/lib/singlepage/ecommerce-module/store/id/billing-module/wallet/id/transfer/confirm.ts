import type { z } from "zod";
import {
  type IWalletResults,
  confirmStoreWalletTransferSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  billingModuleWalletId: string;
  data: Omit<
    z.input<typeof confirmStoreWalletTransferSchema>,
    "storeId" | "walletId"
  >;
}
export type IResult = IWalletResults["confirm"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    walletId: _walletId,
    ...fields
  } = confirmStoreWalletTransferSchema.parse({
    ...props.data,
    storeId: props.ecommerceModuleStoreId,
    walletId: props.billingModuleWalletId,
  });
  return request<IResult>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/transfers/confirm`,
    fields,
  );
}
