import {
  type IStoreScope,
  storeOrdersPath,
  type IStoreOrderPage,
  type IStorePageQuery,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: Omit<IStorePageQuery, "storeId"> & {
    customerId?: string;
  };
}

export type IResult = IStoreOrderPage;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeOrdersPath(props), props, "GET");
}
