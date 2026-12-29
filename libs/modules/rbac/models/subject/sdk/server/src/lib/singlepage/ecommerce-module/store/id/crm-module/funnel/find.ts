import {
  type IStoreScope,
  storeFunnelsPath,
  type ICrmWorkspaceFunnelPage,
  type ICrmWorkspaceFunnelQuery,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: Omit<ICrmWorkspaceFunnelQuery, "storeId">;
}

export type IResult = ICrmWorkspaceFunnelPage;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeFunnelsPath(props), props, "GET");
}
