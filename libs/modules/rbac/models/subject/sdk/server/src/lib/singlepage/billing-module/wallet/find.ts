import {
  billingModuleWalletFindPath,
  type IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../wallet-accounts";
export type IProps = IAccountRequest;
export type IResult = IWalletOverview;
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(props, "GET", billingModuleWalletFindPath);
}
