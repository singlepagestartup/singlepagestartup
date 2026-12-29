import {
  type IStoreScope,
  storeCustomersPath,
  type IStoreCustomerPage,
  type IStorePageQuery,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: Omit<IStorePageQuery, "storeId">;
}

export type IResult = IStoreCustomerPage;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeCustomersPath(props), props, "GET");
}
