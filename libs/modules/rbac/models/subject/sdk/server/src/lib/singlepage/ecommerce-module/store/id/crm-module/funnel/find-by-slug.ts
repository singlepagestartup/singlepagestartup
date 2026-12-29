import {
  type IStoreScope,
  storeFunnelPath,
  type ICrmWorkspaceFunnel,
  type ICrmWorkspaceFunnelBySlugQuery,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../utils";

export interface IProps extends IRequest, IStoreScope {
  params: Omit<ICrmWorkspaceFunnelBySlugQuery, "storeId">;
}

export type IResult = ICrmWorkspaceFunnel;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeFunnelPath(props), props, "GET");
}
