import {
  ecommerceModuleStoreFindByIdBillingModuleWalletFindPath,
  type IWalletResults,
  storeWalletsSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
}
export type IResult = IWalletResults["storeWallets"];
export function action(props: IProps): Promise<IResult> {
  storeWalletsSchema.parse({ storeId: props.ecommerceModuleStoreId });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleStoreFindByIdBillingModuleWalletFindPath(props),
  );
}
