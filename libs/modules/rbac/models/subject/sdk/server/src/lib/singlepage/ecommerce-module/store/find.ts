import {
  ecommerceModuleStoreListPath,
  type IStoreMembership,
  type IStoreListItem,
  type IStoreQuery,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "./utils";

export interface IProps<
  P extends IStoreQuery | undefined = undefined,
> extends IRequest {
  params?: P;
}

export type IResult<P extends IStoreQuery | undefined = undefined> =
  P extends undefined ? IStoreListItem[] : IStoreMembership[];

export function action<P extends IStoreQuery | undefined = undefined>(
  props: IProps<P>,
): Promise<IResult<P>> {
  return request<IResult<P>>(ecommerceModuleStoreListPath(props), props, "GET");
}
