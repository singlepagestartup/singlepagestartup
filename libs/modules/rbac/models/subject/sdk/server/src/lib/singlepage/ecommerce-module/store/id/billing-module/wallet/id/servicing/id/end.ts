import {
  type IWalletResults,
  endStoreWalletServicingSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  billingModuleWalletId: string;
  billingModuleWalletAssignmentId: string;
}
export type IResult = IWalletResults["endAssignment"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    walletId: _walletId,
    assignmentId: _assignmentId,
    ...fields
  } = endStoreWalletServicingSchema.parse({
    storeId: props.ecommerceModuleStoreId,
    walletId: props.billingModuleWalletId,
    assignmentId: props.billingModuleWalletAssignmentId,
  });
  return request<IResult>(
    props,
    "PATCH",
    `/ecommerce-module/stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/servicing/${encodeURIComponent(props.billingModuleWalletAssignmentId)}/end`,
    fields,
  );
}
