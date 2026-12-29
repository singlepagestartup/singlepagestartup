import type { z } from "zod";
import {
  type IWalletResults,
  confirmStoreWalletPaymentSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  billingModuleWalletId: string;
  ecommerceModuleOrderId: string;
  data: Omit<
    z.input<typeof confirmStoreWalletPaymentSchema>,
    "storeId" | "walletId" | "orderId"
  >;
}
export type IResult = IWalletResults["pay"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    walletId: _walletId,
    orderId: _orderId,
    ...fields
  } = confirmStoreWalletPaymentSchema.parse({
    ...props.data,
    storeId: props.ecommerceModuleStoreId,
    walletId: props.billingModuleWalletId,
    orderId: props.ecommerceModuleOrderId,
  });
  return request<IResult>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/orders/${encodeURIComponent(props.ecommerceModuleOrderId)}/payments/confirm`,
    fields,
  );
}
