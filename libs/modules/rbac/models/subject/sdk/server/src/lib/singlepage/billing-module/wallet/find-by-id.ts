import {
  billingModuleWalletFindByIdPath,
  type IAccountWallet,
  walletSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleWalletId: string;
}
export type IResult = IAccountWallet;
export function action(props: IProps): Promise<IResult> {
  walletSchema.parse({ walletId: props.billingModuleWalletId });
  return request<IResult>(props, "GET", billingModuleWalletFindByIdPath(props));
}
