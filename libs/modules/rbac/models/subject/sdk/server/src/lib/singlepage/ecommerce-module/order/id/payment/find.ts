import {
  ecommerceModuleOrderFindByIdPaymentFindPath,
  type IWalletResults,
  orderPaymentsSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleOrderId: string;
}
export type IResult = IWalletResults["orderPayments"];
export function action(props: IProps): Promise<IResult> {
  orderPaymentsSchema.parse({ orderId: props.ecommerceModuleOrderId });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleOrderFindByIdPaymentFindPath(props),
  );
}
