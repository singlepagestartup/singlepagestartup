import {
  type IWalletResults,
  cancelSubscriptionRenewalSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleOrderId: string;
}
export type IResult = IWalletResults["cancelSubscriptionRenewal"];
export function action(props: IProps): Promise<IResult> {
  const { orderId: _orderId, ...fields } =
    cancelSubscriptionRenewalSchema.parse({
      orderId: props.ecommerceModuleOrderId,
    });
  return request<IResult>(
    props,
    "POST",
    `/ecommerce-module/orders/${encodeURIComponent(props.ecommerceModuleOrderId)}/subscription-renewal/cancel`,
    fields,
  );
}
