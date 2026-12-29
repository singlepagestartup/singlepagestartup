import type { z } from "zod";
import {
  type IWalletResults,
  prepareWalletPaymentSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleWalletId: string;
  ecommerceModuleOrderId: string;
  data: Omit<
    z.input<typeof prepareWalletPaymentSchema>,
    "walletId" | "orderId"
  >;
}
export type IResult = IWalletResults["preparePayment"];
export function action(props: IProps): Promise<IResult> {
  const {
    walletId: _walletId,
    orderId: _orderId,
    ...fields
  } = prepareWalletPaymentSchema.parse({
    ...props.data,
    walletId: props.billingModuleWalletId,
    orderId: props.ecommerceModuleOrderId,
  });
  return request<IResult>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/orders/${encodeURIComponent(props.ecommerceModuleOrderId)}/payments/prepare`,
    fields,
  );
}
