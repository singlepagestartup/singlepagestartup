import {
  type IStoreScope,
  ecommerceModuleStorePath,
  type IStoreMembership,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "./utils";

export interface IProps extends IRequest, IStoreScope {
  params?: { tasks?: boolean };
}

export type IResult = IStoreMembership;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(ecommerceModuleStorePath(props), props, "GET");
}
