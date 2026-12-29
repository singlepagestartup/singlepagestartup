import {
  type IStoreScope,
  storeProductCountPath,
  type IStoreProductCount,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: undefined;
}

export type IResult = IStoreProductCount;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeProductCountPath(props), props, "GET");
}
