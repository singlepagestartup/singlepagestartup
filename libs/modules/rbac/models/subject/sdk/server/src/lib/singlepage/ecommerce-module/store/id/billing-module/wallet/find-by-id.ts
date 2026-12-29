import {
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdPath,
  type IStoreSettlementWallet,
  storeWalletSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  billingModuleWalletId: string;
}
export type IResult = IStoreSettlementWallet;
export function action(props: IProps): Promise<IResult> {
  storeWalletSchema.parse({
    storeId: props.ecommerceModuleStoreId,
    walletId: props.billingModuleWalletId,
  });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdPath(props),
  );
}
