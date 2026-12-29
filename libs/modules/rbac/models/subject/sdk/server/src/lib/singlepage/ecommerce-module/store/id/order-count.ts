import {
  type IStoreScope,
  storeOrderCountPath,
  type IStoreOrderCount,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: undefined;
}

export type IResult = IStoreOrderCount;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeOrderCountPath(props), props, "GET");
}
