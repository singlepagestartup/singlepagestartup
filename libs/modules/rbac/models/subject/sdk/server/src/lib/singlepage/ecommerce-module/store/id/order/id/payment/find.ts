import {
  ecommerceModuleStoreFindByIdOrderFindByIdPaymentFindPath,
  type IWalletResults,
  storeOrderPaymentsSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  ecommerceModuleOrderId: string;
}
export type IResult = IWalletResults["orderPayments"];
export function action(props: IProps): Promise<IResult> {
  storeOrderPaymentsSchema.parse({
    storeId: props.ecommerceModuleStoreId,
    orderId: props.ecommerceModuleOrderId,
  });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleStoreFindByIdOrderFindByIdPaymentFindPath(props),
  );
}
