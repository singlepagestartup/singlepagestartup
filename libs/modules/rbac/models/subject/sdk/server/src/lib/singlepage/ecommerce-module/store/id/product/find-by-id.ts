import {
  type IStoreProductScope,
  storeProductPath,
  type IStoreProductDetail,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";
export interface IProps extends IRequest, IStoreProductScope {
  params?: { ordersOffset?: number };
}
export type IResult = IStoreProductDetail;
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeProductPath(props), props, "GET");
}
