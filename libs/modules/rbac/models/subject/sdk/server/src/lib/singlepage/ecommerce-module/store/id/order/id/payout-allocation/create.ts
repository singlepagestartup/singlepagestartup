import type { z } from "zod";
import {
  type IWalletResults,
  allocateOrderPayoutSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  ecommerceModuleOrderId: string;
  data: Omit<z.input<typeof allocateOrderPayoutSchema>, "storeId" | "orderId">;
}
export type IResult = IWalletResults["allocate"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    orderId: _orderId,
    ...fields
  } = allocateOrderPayoutSchema.parse({
    ...props.data,
    storeId: props.ecommerceModuleStoreId,
    orderId: props.ecommerceModuleOrderId,
  });
  return request<IResult>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/orders/${encodeURIComponent(props.ecommerceModuleOrderId)}/payout-allocations`,
    fields,
  );
}
