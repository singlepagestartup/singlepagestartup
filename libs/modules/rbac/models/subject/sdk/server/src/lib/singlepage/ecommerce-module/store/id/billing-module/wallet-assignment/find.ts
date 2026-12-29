import {
  ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindPath,
  type IWalletResults,
  storeWalletAssignmentsSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
}
export type IResult = IWalletResults["storeAccounts"];
export function action(props: IProps): Promise<IResult> {
  storeWalletAssignmentsSchema.parse({ storeId: props.ecommerceModuleStoreId });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindPath(props),
  );
}
