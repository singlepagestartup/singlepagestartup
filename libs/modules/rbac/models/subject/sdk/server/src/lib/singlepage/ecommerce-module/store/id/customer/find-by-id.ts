import {
  type IStoreCustomerScope,
  storeCustomerPath,
  type IStoreCustomer,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";

export interface IProps extends IRequest, IStoreCustomerScope {
  params?: undefined;
}

export type IResult = IStoreCustomer;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeCustomerPath(props), props, "GET");
}
