import {
  type IStoreScope,
  storeProductsPath,
  type IStoreProductList,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";
export interface IProps extends IRequest, IStoreScope {
  params: { offset: number; limit?: number; search?: string };
}
export type IResult = IStoreProductList;
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeProductsPath(props), props, "GET");
}
