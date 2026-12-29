import {
  ecommerceModuleStoreFindByIdBillingModuleWalletOptionsPath,
  type IStoreWalletOptions,
  storeWalletOptionsSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
}
export type IResult = IStoreWalletOptions;
export function action(props: IProps): Promise<IResult> {
  storeWalletOptionsSchema.parse({ storeId: props.ecommerceModuleStoreId });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleStoreFindByIdBillingModuleWalletOptionsPath(props),
  );
}
