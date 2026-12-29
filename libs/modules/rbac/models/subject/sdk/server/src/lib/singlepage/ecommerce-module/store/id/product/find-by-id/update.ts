import {
  type IStoreProductScope,
  storeProductPath,
  type IStoreProductDetail,
  type IStoreProductUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../utils";
export interface IProps extends IRequest, IStoreProductScope {
  data: IStoreProductUpdate;
}
export type IResult = IStoreProductDetail;
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeProductPath(props), props, "PATCH", props.data);
}
