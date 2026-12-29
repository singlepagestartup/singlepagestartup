import {
  type IStoreOrderScope,
  storeOrderPath,
  type IStoreOrderDetail,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";

export interface IProps extends IRequest, IStoreOrderScope {
  params?: undefined;
}

export type IResult = IStoreOrderDetail;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeOrderPath(props), props, "GET");
}
